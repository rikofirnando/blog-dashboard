import { randomUUID } from "node:crypto";
import { mkdtemp, readFile, readdir, rm, stat, utimes } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { PgBoss } from "pg-boss";
import sharp from "sharp";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { POST as enqueue } from "../../src/app/api/admin/import/notion/route";
import { GET as getJob } from "../../src/app/api/admin/import/notion/[id]/route";
import { HEAD, PATCH, POST as createUpload } from "../../src/app/api/admin/import/notion/uploads/[[...upload]]/route";
import { POST as create } from "../../src/app/api/admin/posts/route";
import { POST as publish } from "../../src/app/api/admin/posts/[id]/publish/route";
import { GET as deliver } from "../../src/app/uploads/[...path]/route";
import { getDb, getPool } from "../../src/db/client";
import { categories, importJobs, media, permissions, posts, postTags, sessions, tags, userPermissions, users } from "../../src/db/schema";
import { permissionCatalog } from "../../src/lib/permissions";
import { digest, newToken } from "../../src/server/auth/crypto";
import { notionArchives, notionExpiry } from "../../src/server/notion/storage";
import { validateEntry } from "../../src/server/notion/zip";
import { presentArticleHtml } from "../../src/server/render/article-presentation";
import { purgeNotionUploads } from "../../src/server/services/notion-import";
import { editorPreview, issuePreview, readPreview, sharedPreview, signPreview } from "../../src/server/services/preview";
import { registerJobs } from "../../src/worker/jobs";
import { stopJobClient } from "../../src/worker/queues";

let container: StartedPostgreSqlContainer | undefined;
let worker: PgBoss | undefined;
let folder: string;
let token: string;
let importer: string;
let category: string;
const origin = "https://blog.test";
const api = "/api/admin/import/notion";
const context = <T extends object>(params: T) => ({ params: Promise.resolve(params) });

function http(path: string, method = "GET", data?: BodyInit, initial?: HeadersInit, session = token) {
  const headers = new Headers(initial);
  headers.set("Origin", origin);
  headers.set("Cookie", "__Host-riko-session=" + session);
  return new Request(origin + path, { method, headers, body: data });
}
const json = { "Content-Type": "application/json" };
const tus = { "Tus-Resumable": "1.0.0" };

async function account() {
  const db = getDb();
  const [user] = await db.insert(users).values({ name: "Import test", email: randomUUID() + "@example.com" }).returning();
  const secret = newToken();
  await db.insert(sessions).values({ id: digest(secret), userId: user.id, expiresAt: new Date(Date.now() + 3600_000) });
  await db.insert(userPermissions).values({ userId: user.id, permission: "notion:import" });
  return { id: user.id, secret };
}

beforeAll(async () => {
  container = await new PostgreSqlContainer("postgres:16-alpine").start();
  folder = await mkdtemp(join(tmpdir(), "blog-phase5-"));
  vi.stubEnv("DATABASE_URL", container.getConnectionUri());
  vi.stubEnv("UPLOADS_DIR", folder);
  vi.stubEnv("AUTH_SECRET", "phase-5-preview-test-signature-secret");
  vi.stubEnv("APP_URL", origin);
  await migrate(getDb(), { migrationsFolder: "./drizzle" });
  await getDb().insert(permissions).values(permissionCatalog.map(([code, description]) => ({ code, description }))).onConflictDoNothing();
  ({ id: importer, secret: token } = await account());
  [{ id: category }] = await getDb().insert(categories).values({ name: "Tutorial", slug: "tutorial" }).returning();
  worker = new PgBoss(container.getConnectionUri());
  await worker.start();
  await registerJobs(worker);
}, 120_000);

afterAll(async () => {
  try {
    await worker?.stop();
    await stopJobClient();
    if (container) await getPool().end();
  } finally {
    await container?.stop();
    if (folder) await rm(folder, { recursive: true, force: true });
    vi.unstubAllEnvs();
  }
}, 30_000);

async function upload(filename: string) {
  const file = new Uint8Array(await readFile("tests/fixtures/" + filename));
  const res = await createUpload(http(api + "/uploads", "POST", undefined, {
    ...tus, "Upload-Length": String(file.length), "Upload-Metadata": "filename " + Buffer.from(filename).toString("base64"),
  }), context({}));
  expect(res.status, await res.text()).toBe(201);
  const location = res.headers.get("Location")!;
  const key = location.split("/").at(-1)!;
  const part = context({ upload: [key] });
  const offset = Math.floor(file.length / 2);
  const append = (start: number, end: number) => PATCH(http(location, "PATCH", file.slice(start, end), {
    ...tus, "Content-Type": "application/offset+octet-stream", "Upload-Offset": String(start),
  }), part);
  expect((await append(0, offset)).status).toBe(204);
  expect((await HEAD(http(location, "HEAD", undefined, tus), part)).headers.get("Upload-Offset")).toBe(String(offset));
  const other = await account();
  expect((await HEAD(http(location, "HEAD", undefined, tus, other.secret), part)).status).toBe(404);
  expect((await append(offset, file.length)).status).toBe(204);
  return key;
}
async function queue(data: object) {
  const res = await enqueue(http(api, "POST", JSON.stringify(data), json), undefined);
  expect(res.status, await res.clone().text()).toBe(202);
  return res.json();
}

async function waitFor(id: string, status: string) {
  const state = async () => (await getJob(http(api + "/" + id), context({ id }))).json();
  await expect.poll(async () => {
    const job = await state();
    return { status: job.status, error: job.report.error };
  }, { timeout: 20_000, interval: 250 }).toMatchObject({ status });
  return state();
}

it("AC-P1 konten editor sama dengan HTML publikasi dan preview bertanda tangan", async () => {
  await getDb().insert(userPermissions).values(["post:create", "post:read", "post:publish", "post:update:own"]
    .map((permission) => ({ userId: importer, permission })));
  const contentJson = { type: "doc", content: [
    { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Subjudul" }] },
    { type: "paragraph", content: [{ type: "text", text: "Teks dari editor" }] },
    { type: "codeBlock", attrs: { language: "javascript" }, content: [{ type: "text", text: "const value = 1;" }] },
  ] };
  const response = await create(http("/api/admin/posts", "POST",
    JSON.stringify({ title: "Preview Fase 5", categoryId: category, contentJson }), json), undefined);
  expect(response.status, await response.clone().text()).toBe(201);
  const post = await response.json();
  const input = { id: post.id, title: post.title, permalink: post.permalink, language: "id" as const, contentJson, categoryId: category,
    coverMediaId: null, coverAlt: null, seoTitle: null, metaDescription: null };
  const before = await editorPreview(token, input);
  expect(before.emailHtml).toContain("<h2");
  expect(before.emailHtml).toContain("</p>");
  expect(before.emailHtml).not.toContain("const value = 1;");
  expect(before.emailHtml).toContain("…");
  expect(before.emailHtml).toContain(`href="${before.url}"`);
  expect(before.emailHtml).toContain("Baca Selengkapnya di Web →");
  expect(before.emailHtml).not.toContain("shiki");
  const url = await issuePreview(token, post.id);
  const signed = new URL(url).pathname.split("/").at(-1)!;
  const now = Date.now();
  const dated = signPreview(post.id, now);
  expect(readPreview(dated, now + notionExpiry - 1)).toBe(post.id);
  expect(readPreview(dated, now + notionExpiry)).toBeUndefined();
  expect(await sharedPreview(signed + "x")).toBeUndefined();

  const final = await publish(http("/api/admin/posts/" + post.id + "/publish", "POST",
    JSON.stringify({ version: post.version }), json), context({ id: post.id }));
  expect(final.status, await final.clone().text()).toBe(200);
  const { contentHtml } = await final.json();
  expect(await presentArticleHtml(contentHtml, input.language, { deferVimeo: true })).toBe(before.html);
  expect(await sharedPreview(signed)).toEqual(before);
});

it("AC-N1 menolak komponen jalur keluar dan entri symlink tanpa meninggalkan file ekstraksi", async () => {
  expect(() => validateEntry(["sample", "..", "entry.md"].join("/"), 0o100644)).toThrow("ZIP_UNSAFE_ENTRY");
  expect(() => validateEntry("/sample/entry.md", 0o100644)).toThrow("ZIP_UNSAFE_ENTRY");
  const key = await upload("notion-rejected-symlink.zip");
  const job = await queue({ uploads: [key] });
  const failed = await waitFor(job.id, "failed");
  expect(failed.report).toMatchObject({ error: "ZIP_UNSAFE_ENTRY", created: [] });
  expect(await readdir(join(folder, ".notion-import", "work"))).toEqual([]);
  expect(await readdir(folder)).toEqual([".notion-import"]);
});

it("AC-N2 impor beberapa part, referensi antarhalaman dan semua gambar tanpa 404", async () => {
  const uploads = await Promise.all([upload("notion-export-sample.zip"), upload("notion-export-part-2.zip")]);
  const jobId = randomUUID();
  const job = await queue({ jobId, uploads });
  expect((await queue({ jobId, uploads })).id).toBe(job.id);
  const done = await waitFor(job.id, "completed");
  expect(done.report.created.map(({ title }: { title: string }) => title).sort()).toEqual(["Panduan", "Sisipan"]);
  expect(done.report.warnings).toEqual(expect.arrayContaining([expect.objectContaining({ message: "Blok Notion diubah menjadi teks.", line: expect.any(Number) })]));
  expect(done.report.failedAssets).toEqual([]);
  const imported = await getDb().select().from(posts).where(eq(posts.authorId, importer));
  const articles = imported.filter((post) => post.title === "Panduan" || post.title === "Sisipan");
  expect(articles).toHaveLength(2);
  for (const article of articles) {
    expect(article).toMatchObject({ status: "draft", categoryId: category });
    const other = articles.find(({ id }) => id !== article.id)!;
    expect(article.contentHtml).toContain('href="/p/' + other.permalink + '"');
    expect(article.publishedAt?.toISOString()).toBe(article.title === "Panduan" ? "2026-10-01T17:00:00.000Z" : "2026-10-02T17:00:00.000Z");
    const labels = await getDb().select({ slug: tags.slug }).from(postTags)
      .innerJoin(tags, eq(postTags.tagId, tags.id)).where(eq(postTags.postId, article.id));
    expect(labels.map(({ slug }) => slug)).toContain(article.title === "Panduan" ? "qa" : "metadata-impor");
    const urls = Array.from(article.contentHtml.matchAll(/<img\b[^>]*\bsrc="([^"]+)"/g), ([, url]) => url);
    expect(urls).toHaveLength(1);
    for (const url of urls) {
      expect(url).toMatch(new RegExp("^/uploads/notion-import/" + job.id + "/"));
      const image = await deliver(new Request(origin + url), context({ path: url.split("/").slice(2) }));
      expect(image.status, url).toBe(200);
      expect(image.headers.get("Content-Type")).toBe("image/webp");
      const metadata = await sharp(Buffer.from(await image.arrayBuffer())).metadata();
      expect(metadata).toMatchObject({ format: "webp", width: 16, height: 16 });
      expect(metadata.exif).toBeUndefined();
    }
  }
  expect(await getDb().select().from(media)).toHaveLength(1);
  expect(await readdir(join(folder, ".notion-import", "work"))).toEqual([]);
  const repeat = await queue({ reimportId: job.id });
  const repeated = await waitFor(repeat.id, "completed");
  expect(repeated.report.created.map(({ permalink }: { permalink: string }) => permalink)).toEqual(["panduan-2", "sisipan-2"]);
  const past = new Date(Date.now() - notionExpiry - 1000);
  await utimes(notionArchives(job.id), past, past);
  await getDb().update(importJobs).set({ createdAt: past }).where(eq(importJobs.id, job.id));
  await purgeNotionUploads();
  await expect(stat(notionArchives(job.id))).rejects.toMatchObject({ code: "ENOENT" });
  expect((await (await getJob(http(api + "/" + job.id), context({ id: job.id }))).json()).retained).toBe(false);
}, 45_000);
