import { randomUUID } from "node:crypto";
import { link, mkdir, readdir, rm, stat } from "node:fs/promises";
import { join } from "node:path";
import { and, desc, eq, inArray, isNull, lt, lte, or, sql } from "drizzle-orm";
import type { z } from "zod";
import { getDb } from "../../db/client";
import { importJobs } from "../../db/schema";
import { notionPartName, notionSource, type notionJobInput } from "../../lib/notion-input";
import { enqueue, jobNames } from "../../worker/queues";
import { AuthError, conflict } from "../auth/errors";
import { requirePermission, type Actor } from "../auth/session";
import { notionArchives, notionExpiry, notionIncoming } from "../notion/storage";
import { audit, securityTransaction, type RequestDetails } from "./security";
import { finishedNotionUpload } from "./notion-uploads";

const missing = () => new AuthError(404, { error: "NOTION_JOB_NOT_FOUND" });
function view(job: typeof importJobs.$inferSelect) {
  const { id, status, source, progress, report, createdAt, finishedAt } = job;
  let names = job.fileNames;
  if (!names.length && source === "notion" && job.sourceFile.startsWith("{")) {
    try { names = notionSource.safeParse(JSON.parse(job.sourceFile)).data?.names ?? []; } catch {}
  }
  return { id, status, source, names, progress, report, createdAt, finishedAt,
    retained: source === "notion" && !!job.sourceFile && +createdAt + notionExpiry > Date.now() };
}

export async function listImportHistory(actor: Actor) {
  const scope = actor.isSuperAdmin ? undefined : eq(importJobs.userId, actor.id);
  const rows = await Promise.all((["notion", "markdown"] as const).map((source) =>
    getDb().select().from(importJobs).where(and(scope, eq(importJobs.source, source), eq(importJobs.historyHidden, false)))
      .orderBy(desc(importJobs.createdAt)).limit(25)));
  return rows.flat().sort((a, b) => +b.createdAt - +a.createdAt).map(view);
}

export async function importHistoryCounts(actor: Actor) {
  const db = getDb();
  const scope = actor.isSuperAdmin ? undefined : eq(importJobs.userId, actor.id);
  const visible = and(scope, eq(importJobs.historyHidden, false));
  const deletable = inArray(importJobs.status, ["completed", "failed"]);
  const counts = async (source: "notion" | "markdown") => {
    const filter = and(visible, eq(importJobs.source, source));
    const [total, removable] = await Promise.all([db.$count(importJobs, filter), db.$count(importJobs, and(filter, deletable))]);
    return { total, removable };
  };
  const [notion, markdown] = await Promise.all([counts("notion"), counts("markdown")]);
  return { notion, markdown };
}

export async function hideImportHistory(token: string | undefined,
  selection: { id: string } | { ids: string[] } | { source: "notion" | "markdown"; through: string }, details: RequestDetails) {
  await securityTransaction(async (tx) => {
    const actor = await requirePermission("notion:import", token, tx);
    const ids = "source" in selection ? undefined : [...new Set("ids" in selection ? selection.ids : [selection.id])];
    const through = "through" in selection ? new Date(selection.through) : undefined;
    const deleted = await tx.update(importJobs).set({ historyHidden: true }).where(and(
      "source" in selection ? and(eq(importJobs.source, selection.source), lte(importJobs.createdAt, through!),
        or(isNull(importJobs.finishedAt), lte(importJobs.finishedAt, through!))) : inArray(importJobs.id, ids!),
      actor.isSuperAdmin ? undefined : eq(importJobs.userId, actor.id),
      eq(importJobs.historyHidden, false), inArray(importJobs.status, ["completed", "failed"]),
    )).returning({ id: importJobs.id });
    if (ids && ids.length !== deleted.length) throw conflict("IMPORT_HISTORY_UNAVAILABLE");
    for (const { id } of deleted) await audit(tx, "import.history_hidden", details, actor.id, id, {}, "import");
  });
}

export async function listNotionJobs(actor: Actor) {
  return (await getDb().select().from(importJobs)
    .where(and(eq(importJobs.source, "notion"), eq(importJobs.historyHidden, false), actor.isSuperAdmin ? undefined : eq(importJobs.userId, actor.id))).orderBy(desc(importJobs.createdAt)).limit(25)).map(view);
}

export async function notionJob(actor: Actor, id: string) {
  const [job] = await getDb().select().from(importJobs).where(and(eq(importJobs.id, id), eq(importJobs.source, "notion"),
    actor.isSuperAdmin ? undefined : eq(importJobs.userId, actor.id)));
  if (!job) throw missing();
  return view(job);
}

export async function queueNotion(
  token: string | undefined, input: z.infer<typeof notionJobInput>, details: RequestDetails,
) {
  const actor = await requirePermission("notion:import", token);
  const id = input.jobId ?? randomUUID();
  const directory = notionArchives(id);
  return securityTransaction(async (tx) => {
    await requirePermission("notion:import", token, tx);
    const [existing] = await tx.select().from(importJobs).where(eq(importJobs.id, id));
    if (existing) {
      if (existing.userId !== actor.id || existing.source !== "notion") throw missing();
      return view(existing);
    }
    let files;
    let separateArchives: boolean;
    if ("reimportId" in input) {
      const [source] = await tx.select().from(importJobs).where(and(eq(importJobs.id, input.reimportId), eq(importJobs.source, "notion"),
        actor.isSuperAdmin ? undefined : eq(importJobs.userId, actor.id)));
      if (!source || !source.sourceFile || +source.createdAt + notionExpiry <= Date.now()) throw missing();
      const stored = notionSource.parse(JSON.parse(source.sourceFile));
      separateArchives = stored.separateArchives;
      files = stored.names.map((name, part) => ({ name, path: join(notionArchives(source.id), notionPartName(part, name)) }));
    } else {
      separateArchives = input.separateArchives;
      files = await Promise.all(input.uploads.map((key) => finishedNotionUpload(key, actor.id, separateArchives)));
    }
    await rm(directory, { recursive: true, force: true });
    await mkdir(directory, { recursive: true, mode: 0o700 });
    try {
      for (const [index, archive] of files.entries()) {
        await link(archive.path, join(directory, notionPartName(index, archive.name)));
      }
      const [job] = await tx.insert(importJobs).values({ id, userId: actor.id, fileNames: files.map(({ name }) => name), sourceFile: JSON.stringify({ names: files.map(({ name }) => name), separateArchives }) }).returning();
      await enqueue(tx, jobNames.notion, { id });
      await audit(tx, "notion.import_queued", details, actor.id, id, { parts: files.length }, "notion-import");
      return view(job);
    } catch (error) {
      await rm(directory, { recursive: true, force: true });
      throw error;
    }
  });
}

export async function purgeNotionUploads() {
  const db = getDb();
  const old = await db.select({ id: importJobs.id }).from(importJobs).where(and(
    lt(importJobs.createdAt, new Date(Date.now() - notionExpiry)),
    sql`${importJobs.sourceFile} <> '' AND ${importJobs.status} IN ('completed','failed')`,
  )).limit(50);
  for (const { id } of old) {
    await rm(notionArchives(id), { recursive: true, force: true });
    await db.update(importJobs).set({ sourceFile: "" }).where(eq(importJobs.id, id));
  }
  for (const file of await readdir(notionIncoming()).catch((error) => {
    if (error.code === "ENOENT") return [];
    throw error;
  })) {
    if (!/^[a-f\d-]{36}--[a-f\d-]{36}$/.test(file)) continue;
    const stored = join(notionIncoming(), file);
    const entry = await stat(stored).catch(() => undefined);
    if (entry && +entry.mtime < Date.now() - 86_400_000) {
      await Promise.all([rm(stored, { force: true }), rm(stored + ".json", { force: true })]);
    }
  }
}
