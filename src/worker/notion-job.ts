import { createHash } from "node:crypto";
import { copyFile, readFile, rm, stat } from "node:fs/promises";
import { join, posix } from "node:path";
import { eq } from "drizzle-orm";
import { getDb, getPool } from "../db/client";
import { importJobs, media } from "../db/schema";
import { mediaUrl } from "../lib/media-path";
import { isNotionArchive, notionPageLimit, notionPartName, notionSource, type NotionReport } from "../lib/notion-input";
import { AuthError } from "../server/auth/errors";
import { cleanNotionTitle, parseNotionCsv, readNotionPage, type NotionAsset, type NotionPage } from "../server/notion/parse";
import { notionArchives, notionRoot } from "../server/notion/storage";
import { ArchiveError, extractNotion, notionArchivePrefix } from "../server/notion/zip";
import { commitImportDrafts } from "../server/services/posts";
import { audit, securityTransaction } from "../server/services/security";
import { processMedia } from "./media-job";
import { classify, prepareStorage, stagePath } from "./storage";

const document = /\.(?:md|markdown|html?)$/i;
const attachment = /\.(?:jpe?g|png|gif|webp|avif|heic|heif|mp4|webm|pdf|svg)$/i;
const nameKey = (value: string) => value.trim().normalize("NFC").toLocaleLowerCase("id");
const ignore = (name: string) => name.split("/").some((part) => part.startsWith(".") || part === "__MACOSX");

function assetId(jobId: string, file: string) {
  const bytes = createHash("sha256").update(jobId).update("\0").update(file).digest();
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = bytes.subarray(0, 16).toString("hex");
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
}

async function importAsset(jobId: string, userId: string, name: string, file: string, size: number): Promise<NotionAsset> {
  const db = getDb();
  const id = assetId(jobId, name);
  const [previous] = await db.select().from(media).where(eq(media.id, id));
  if (!previous || previous.status === "pending") {
    const format = await classify(file, size, false, true);
    const uploadKey = "raw-" + id;
    await copyFile(file, stagePath(uploadKey));
    await db.insert(media).values({
      id, kind: format.kind, mimeType: format.mime, sizeBytes: BigInt(size), uploadKey,
      storagePath: "notion-import/" + jobId + "/" + id + "." + format.extension,
      originalName: posix.basename(name).slice(0, 255), uploaderId: userId, source: "notion-import", status: "pending",
    }).onConflictDoNothing();
    await processMedia(id, true);
  }
  const [row] = await db.select().from(media).where(eq(media.id, id));
  const url = row && mediaUrl(row.storagePath);
  if (row?.status !== "ready" || !url) throw new AuthError(422, { error: "MEDIA_PROCESSING_FAILED" });
  if (row.kind !== "image" && row.kind !== "video" && row.kind !== "file") throw new Error("Invalid media kind");
  return { id, kind: row.kind, url };
}

export async function runNotionImport(id: string, finalAttempt: boolean) {
  const db = getDb();
  const connection = await getPool().connect();
  let locked = false;
  let workspace: string | undefined;
  const report: NotionReport = { created: [], warnings: [], failedAssets: [], failedFiles: [] };
  try {
    const result = await connection.query<{ acquired: boolean }>("SELECT pg_try_advisory_lock(18464, hashtext($1)) AS acquired", [id]);
    locked = result.rows[0].acquired;
    if (!locked) throw new Error("Notion import is already running");
    const [job] = await db.select().from(importJobs).where(eq(importJobs.id, id));
    if (!job || ["completed", "failed"].includes(job.status)) return;
    if (!job.userId) throw new ArchiveError("NOTION_IMPORT_ACCOUNT_UNAVAILABLE");
    const userId = job.userId;
    const setProgress = async (progress: number) => {
      await db.update(importJobs).set({ status: "running", progress }).where(eq(importJobs.id, id));
    };
    await setProgress(3);
    const { names, separateArchives } = notionSource.parse(JSON.parse(job.sourceFile));
    const sources = names.map((name, index) => ({ name, file: join(notionArchives(id), notionPartName(index, name)) }));
    const archives = sources.filter(({ name }) => isNotionArchive(name));
    const extracted = await extractNotion(archives.map(({ file }) => file), join(notionRoot(), "work"),
      separateArchives ? archives.map(({ name }) => name) : undefined);
    workspace = extracted.root;
    report.failedFiles.push(...extracted.failed);
    for (const { name, file } of sources) {
      if (isNotionArchive(name)) continue;
      let path = name;
      for (let attempt = 2; extracted.files.has(path); attempt++) path = `halaman-${attempt}/${name}`;
      extracted.files.set(path, { file, size: (await stat(file)).size, digest: "" });
    }
    await setProgress(12);

    const warn = (file: string, message: string, line?: number) => {
      if (report.warnings.length < 5000) report.warnings.push({ file, message: message.slice(0, 500), line });
    };
    const seenFailures = new Set<string>();
    const failed = (file: string, message: string) => {
      if (seenFailures.size >= 5000 || seenFailures.has(file)) return;
      seenFailures.add(file);
      report.failedAssets.push({ file: file.slice(0, 1024), message });
    };
    const files = Array.from(extracted.files).filter(([name]) => !ignore(name));
    const metadata = new Map<string, Record<string, string>>();
    for (const [file, entry] of files.filter(([name]) => /\.csv$/i.test(name))) {
      try {
        if (entry.size > 5_000_000) throw new Error("CSV size limit");
        for (const row of parseNotionCsv(await readFile(entry.file, "utf8"))) {
          const fields = Object.entries(row);
          const title = fields.find(([key]) => /^(?:name|title|nama|judul)$/i.test(key.trim()))?.[1] ?? fields[0]?.[1];
          const path = separateArchives ? posix.dirname(file).split("/")[0] : "";
          if (title) metadata.set(path + ":" + nameKey(title), row);
        }
      } catch { warn(file, "Properti CSV tidak dapat dibaca."); }
    }

    const pages: NotionPage[] = [];
    for (const [file, entry] of files.filter(([name]) => document.test(name))) {
      if (entry.size > notionPageLimit) {
        report.failedFiles.push({ file, message: "Halaman melampaui batas 1 MB dan dilewati." });
        continue;
      }
      try {
        const source = await readFile(entry.file, "utf8");
        if (!source.trim()) throw new Error("Halaman kosong");
        const path = separateArchives ? posix.dirname(file).split("/")[0] : "";
        pages.push(readNotionPage(file, source, metadata.get(path + ":" + nameKey(cleanNotionTitle(file)))));
      } catch { report.failedFiles.push({ file, message: "Halaman kosong atau tidak dapat dibaca." }); }
    }
    if (separateArchives) {
      for (const [index, { name }] of archives.entries()) {
        const prefix = notionArchivePrefix(name, index);
        if (!extracted.failed.some(({ file }) => file === name) && !pages.some(({ file }) => file.startsWith(prefix))) {
          report.failedFiles.push({ file: name, message: "NOTION_NO_ARTICLES" });
        }
      }
    }
    if (!pages.length) throw new ArchiveError("NOTION_NO_ARTICLES");
    await setProgress(25);
    await prepareStorage();
    const assets = new Map<string, NotionAsset>();
    const candidates = files.filter(([name]) => attachment.test(name));
    for (const [index, [name, { file, size }]] of candidates.entries()) {
      try {
        assets.set(name, await importAsset(id, userId, name, file, size));
      } catch (error) {
        if (!(error instanceof AuthError)) throw error;
        failed(name, error.body.error);
      }
      if ((index + 1) % 10 === 0) await setProgress(25 + Math.floor(55 * (index + 1) / candidates.length));
    }
    await setProgress(85);
    await securityTransaction(async (tx) => {
      report.created = await commitImportDrafts(tx, userId, pages.map((page) => ({
        ...page,
        build: (permalinks) => page.build({ pages: permalinks, assets,
          warn: (message, line) => warn(page.file, message, line), failed }),
      })), warn);
      await tx.update(importJobs).set({ report, status: "completed", progress: 100, finishedAt: new Date() })
        .where(eq(importJobs.id, id));
      await audit(tx, "notion.import_completed", { ipHash: "", userAgent: null }, userId, id,
        { created: report.created.length, failedFiles: report.failedFiles.length, failedAssets: report.failedAssets.length, warnings: report.warnings.length }, "notion-import");
    });
  } catch (error) {
    if (!locked || (!(error instanceof ArchiveError) && !(error instanceof AuthError) && !finalAttempt)) throw error;
    report.created = [];
    report.error = error instanceof ArchiveError ? error.message : error instanceof AuthError ? error.body.error : "NOTION_IMPORT_FAILED";
    await db.update(importJobs).set({ report, status: "failed", finishedAt: new Date() }).where(eq(importJobs.id, id));
  } finally {
    try {
      if (workspace) await rm(workspace, { recursive: true, force: true });
    } finally {
      try {
        if (locked) await connection.query("SELECT pg_advisory_unlock(18464, hashtext($1))", [id]);
      } finally { connection.release(); }
    }
  }
}
