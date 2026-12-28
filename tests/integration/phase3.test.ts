import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import { eq, sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { PgBoss } from "pg-boss";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { POST as createPost } from "../../src/app/api/admin/posts/route";
import { DELETE as deletePost, PATCH as patchPost } from "../../src/app/api/admin/posts/[id]/route";
import { POST as publish } from "../../src/app/api/admin/posts/[id]/publish/route";
import { POST as schedule } from "../../src/app/api/admin/posts/[id]/schedule/route";
import { POST as restore } from "../../src/app/api/admin/posts/[id]/restore/route";
import { POST as restoreRevision } from "../../src/app/api/admin/posts/[id]/revisions/[revisionId]/restore/route";
import { GET as getRedirect } from "../../src/app/(public)/p/[permalink]/route";
import { GET as listMedia, POST as uploadMedia } from "../../src/app/api/admin/media/route";
import { DELETE as deleteMedia, GET as readMedia } from "../../src/app/api/admin/media/[id]/route";
import { HEAD as tusHead, PATCH as tusPatch, POST as tusCreate } from "../../src/app/api/admin/uploads/[[...upload]]/route";
import { GET as deliver } from "../../src/app/uploads/[...path]/route";
import { GET as notifications, PATCH as markNotifications } from "../../src/app/api/admin/notifications/route";
import { POST as scheduler } from "../../src/app/api/admin/scheduler/route";
import { POST as schedulerSocial } from "../../src/app/api/admin/scheduler/social/route";
import { getDb, getPool } from "../../src/db/client";
import { categories, dashboardNotifications, media, postMedia, postRevisions, posts, schedulerRules, schedulerTasks, sessions, userPermissions, users } from "../../src/db/schema";
import { nextRuleSlot } from "../../src/lib/scheduler-input";
import { digest, newToken } from "../../src/server/auth/crypto";
import { sessionToken } from "../../src/server/auth/http";
import { requireSession } from "../../src/server/auth/session";
import { countPostTabs } from "../../src/server/services/posts";
import { bootstrapAdmin } from "../../src/server/services/bootstrap-admin";
import { runSchedulerTask } from "../../src/server/services/scheduler";
import { registerJobs } from "../../src/worker/jobs";
import { jobNames, stopJobClient } from "../../src/worker/queues";
import type { Permission } from "../../src/lib/permissions";

let container: StartedPostgreSqlContainer | undefined;
let worker: PgBoss | undefined;
let directory: string | undefined;
let actorCookie: string;
let categoryId: string;
let counter = 0;
const origin = "https://blog.test";
const capabilities: Permission[] = ["post:create", "post:read", "post:update:any", "post:publish", "post:delete", "media:upload", "media:delete"];

async function account(grants: Permission[] = capabilities, superAdmin = false) {
  const [user] = await getDb().insert(users).values({
    name: "Phase Three", email: `phase3-${++counter}@example.com`,
    ...(superAdmin ? { isSuperAdmin: true, totpEnabled: true } : {}),
  }).returning();
  await getDb().insert(userPermissions).values(grants.map((permission) => ({ permission, userId: user.id })));
  const token = newToken();
  await getDb().insert(sessions).values({ id: digest(token), userId: user.id, expiresAt: sql`now() + interval '7 days'` });
  return "__Host-riko-session=" + token;
}

function request(path: string, method: string, data?: unknown, cookie = actorCookie, headers?: HeadersInit) {
  const head = new Headers(headers);
  head.set("Cookie", cookie);
  head.set("Origin", origin);
  if (data instanceof Uint8Array) {
    head.set("Content-Length", String(data.byteLength));
    return new Request(origin + path, { method, headers: head, body: new Uint8Array(data) });
  }
  if (data instanceof FormData) return new Request(origin + path, { method, headers: head, body: data });
  if (data !== undefined) head.set("Content-Type", "application/json");
  return new Request(origin + path, {
    method, headers: head, ...(data === undefined ? {} : { body: JSON.stringify(data) }),
  });
}

const context = <T extends object>(params: T) => ({ params: Promise.resolve(params) });
const paragraph = (text: string) => ({ type: "paragraph", content: [{ type: "text", text }] });
const document = (...content: object[]) => ({ type: "doc", content });
const postPath = (id: string, action = "") => `/api/admin/posts/${id}${action ? "/" + action : ""}`;
const uploader = "/api/admin/uploads";
const mediaPath = "/api/admin/media";
const tusHeaders = { "Tus-Resumable": "1.0.0" };

async function newPost(fields: Record<string, unknown> = {}) {
  const response = await createPost(request("/api/admin/posts", "POST", {
    title: "Artikel uji " + ++counter, categoryId, ...fields,
  }), undefined);
  expect(response.status, await response.clone().text()).toBe(201);
  return response.json();
}

async function readyMedia(id: string) {
  await expect.poll(async () => {
    const response = await readMedia(request(mediaPath + "/" + id, "GET"), context({ id }));
    return (await response.json()).status;
  }, { timeout: 20_000, interval: 300 }).toBe("ready");
  return (await readMedia(request(mediaPath + "/" + id, "GET"), context({ id }))).json();
}

beforeAll(async () => {
  container = await new PostgreSqlContainer("postgres:16-alpine").start();
  vi.stubEnv("DATABASE_URL", container.getConnectionUri());
  vi.stubEnv("APP_URL", origin);
  vi.stubEnv("AUTH_SECRET", "article-media-test-secret-only-32-bytes");
  directory = await mkdtemp(join(tmpdir(), "blog-media-"));
  vi.stubEnv("UPLOADS_DIR", directory);
  await migrate(getDb(), { migrationsFolder: "./drizzle" });
  await bootstrapAdmin(getDb(), "phase3-admin@example.com");
  actorCookie = await account();
  const [category] = await getDb().insert(categories).values({ name: "Teknis", slug: "teknis" }).returning();
  categoryId = category.id;
  worker = new PgBoss(container.getConnectionUri());
  worker.on("error", (error) => console.error(error));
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
    if (directory) await rm(directory, { recursive: true, force: true });
    vi.unstubAllEnvs();
  }
}, 30_000);

describe("Artikel Fase 3", () => {
  it("AC-E2 dua sesi dengan versi sama memberikan satu 409 dan menyimpan revisi", async () => {
    const other = await account();
    const post = await newPost({ contentJson: document(paragraph("Awal")) });
    const save = (cookie: string, title: string) => patchPost(
      request(postPath(post.id), "PATCH", { version: post.version, title }, cookie), context({ id: post.id }),
    );
    const responses = await Promise.all([save(actorCookie, "Perubahan pertama"), save(other, "Perubahan kedua")]);
    expect(responses.map((response) => response.status).sort()).toEqual([200, 409]);
    expect(await responses.find((response) => response.status === 409)!.json()).toEqual({ error: "VERSION_CONFLICT" });
    const [stored] = await getDb().select().from(posts).where(eq(posts.id, post.id));
    expect(stored.version).toBe(2);
    const snapshots = await getDb().select().from(postRevisions).where(eq(postRevisions.postId, post.id));
    const revisionId = snapshots.find((row) => row.version === 1)!.id;
    const restored = await restoreRevision(request(postPath(post.id, "revisions/" + revisionId + "/restore"),
      "POST", { version: 2 }), context({ id: post.id, revisionId }));
    expect(restored.status).toBe(200);
    expect(await restored.json()).toMatchObject({ title: post.title, version: 3 });
  });

  it("AC-E4 mengabaikan HTML/TOC klien dan menyaring struktur berbahaya", async () => {
    const post = await newPost({
      contentHtml: "<h1>Klien</h1><script></script>", toc: [{ id: "client" }], wordCount: 99999, excerpt: "Klien",
      contentJson: document(
        { type: "heading", attrs: { level: 1, onclick: "inert" }, content: [{ type: "text", text: "Heading aman" }] },
        { type: "onlineEmbed", attrs: { src: "https://example.invalid/embed/123" } }, { type: "script" },
        paragraph("Ringkasan"), { type: "jumpBreak" }, paragraph("Isi lanjutan"),
      ),
    });
    expect(post.contentHtml).not.toMatch(/<h1\b|<script\b|\son\w+=|<iframe\b|Klien/i);
    expect(post.contentHtml).toContain('<h2 id="heading-aman">');
    expect(post.toc).toEqual([{ level: 2, id: "heading-aman", text: "Heading aman" }]);
    expect(post.excerpt).toBe("Heading aman Ringkasan");
    expect(post.wordCount).toBe(5);
  });

  it("menerbitkan terjadwal, mengalihkan permalink 301, memulihkan Trash dan menghapus permanen", async () => {
    const post = await newPost({ contentJson: document(paragraph("Artikel terjadwal")) });
    const scheduled = await schedule(request(postPath(post.id, "schedule"), "POST", {
      version: post.version, publishedAt: new Date(Date.now() + 3500).toISOString(),
    }), context({ id: post.id }));
    expect(scheduled.status, await scheduled.clone().text()).toBe(200);
    await expect.poll(async () => {
      const [row] = await getDb().select().from(posts).where(eq(posts.id, post.id));
      return row.status;
    }, { timeout: 20_000, interval: 300 }).toBe("published");
    expect((await getDb().select().from(schedulerTasks).where(eq(schedulerTasks.postId, post.id)))[0])
      .toMatchObject({ status: "published", message: expect.stringContaining("Terbit otomatis pada") });
    expect((await getDb().select().from(dashboardNotifications).where(eq(dashboardNotifications.postId, post.id)))[0])
      .toMatchObject({ kind: "published" });

    const edited = await patchPost(request(postPath(post.id), "PATCH", {
      version: 3, permalink: "artikel-published-replaced",
    }), context({ id: post.id }));
    expect(edited.status).toBe(200);
    const redirect = await getRedirect(request("/p/" + post.permalink, "GET"), context({ permalink: post.permalink }));
    expect(redirect?.status).toBe(301);
    expect(redirect?.headers.get("Location")).toBe("/p/artikel-published-replaced");
    const actor = await requireSession(sessionToken(request(postPath(post.id), "GET")));
    const before = await countPostTabs(actor);
    expect(before.all).toBe(before.published + before.scheduled + before.draft + before.archived);
    const trash = () => deletePost(request(postPath(post.id), "DELETE"), context({ id: post.id }));
    expect((await trash()).status).toBe(204);
    const afterTrash = { ...before, all: before.all - 1, published: before.published - 1, trash: before.trash + 1 };
    expect(await countPostTabs(actor)).toEqual(afterTrash);
    expect((await restore(request(postPath(post.id, "restore"), "POST"), context({ id: post.id }))).status).toBe(200);
    expect(await countPostTabs(actor)).toEqual(before);
    expect((await trash()).status).toBe(204);
    expect((await deletePost(request(postPath(post.id) + "?permanent=true", "DELETE"), context({ id: post.id }))).status).toBe(204);
    expect(await countPostTabs(actor)).toEqual({ ...afterTrash, trash: before.trash });
    expect(await getDb().select().from(posts).where(eq(posts.id, post.id))).toHaveLength(0);
  }, 25_000);

  it("memublikasikan artikel tanpa kategori ke Uncategorized dan menolak jump break berlebih", async () => {
    const attempt = (id: string) => publish(request(postPath(id, "publish"), "POST", { version: 1 }), context({ id }));
    const noCategory = await newPost({ categoryId: null });
    const published = await attempt(noCategory.id);
    expect(published.status).toBe(200);
    const [fallback] = await getDb().select().from(categories).where(eq(categories.slug, "uncategorized"));
    expect(fallback.name).toBe("Uncategorized");
    expect(await published.json()).toMatchObject({ categoryId: fallback.id, status: "published" });
    const tooManyBreaks = await newPost({ contentJson: document({ type: "jumpBreak" }, { type: "jumpBreak" }) });
    expect(await (await attempt(tooManyBreaks.id)).json()).toEqual({ error: "TOO_MANY_JUMP_BREAKS" });
  });
});

describe("Media Fase 3", () => {
  it("memvalidasi magic bytes, auto-orient, strip EXIF/GPS, membuat varian dan melacak orphan", async () => {
    const original = await sharp({ create: { width: 800, height: 1800, channels: 3, background: "blue" } })
      .jpeg().withExif({
        IFD0: { Orientation: "6", Artist: "Synthetic fixture" },
        IFD3: { GPSLatitude: "1/1 0/1 0/1", GPSLatitudeRef: "N", GPSLongitude: "2/1 0/1 0/1", GPSLongitudeRef: "E" },
      }).withMetadata({ orientation: 6 }).toBuffer();
    const source = await sharp(original).metadata();
    expect(source.exif!.toString()).toContain("Synthetic fixture");
    expect(source.orientation).toBe(6);
    expect(source.exif!.includes(Buffer.from([0x25, 0x88])) || source.exif!.includes(Buffer.from([0x88, 0x25]))).toBe(true);
    const form = new FormData();
    form.set("file", new File([new Uint8Array(original)], "sample.jpg", { type: "application/octet-stream" }));
    vi.setSystemTime(new Date());
    const [queued, duplicate] = await Promise.all([
      uploadMedia(request(mediaPath, "POST", form), undefined),
      uploadMedia(request(mediaPath, "POST", original, actorCookie, { "X-Filename": "second.jpg" }), undefined),
    ]).finally(() => vi.useRealTimers());
    expect(queued.status, await queued.clone().text()).toBe(202);
    expect(duplicate.status, await duplicate.clone().text()).toBe(202);
    const [first, second] = await Promise.all([queued.json(), duplicate.json()]);
    const names = [first.originalName, second.originalName].sort();
    expect(names[0]).toMatch(/^image_\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}\.jpg$/);
    expect(names[1]).toBe(names[0].replace(".jpg", "_2.jpg"));
    const id = first.id;
    const image = await readyMedia(id);
    expect(image).toMatchObject({
      kind: "image", mimeType: "image/webp", width: 1800, height: 800, blurhash: expect.any(String),
    });
    expect(image.storagePath.split("/").at(-1)).toBe(image.originalName);
    const storedImage = await deliver(request(image.url, "HEAD"), context({ path: image.storagePath.split("/") }));
    expect(storedImage.status).toBe(200);
    expect(storedImage.headers.get("Content-Type")).toBe("image/webp");
    expect(Object.keys(image.variants).sort()).toEqual(["1600", "480", "960", "original"]);
    for (const [label, pathname] of Object.entries(image.variants)) {
      const { width, exif, orientation, xmp } = await sharp(join(directory!, String(pathname))).metadata();
      expect(width).toBe(label === "original" ? 1800 : Number(label));
      expect(exif).toBeUndefined();
      expect(orientation).toBeUndefined();
      expect(xmp).toBeUndefined();
    }

    const fake = await uploadMedia(request(mediaPath, "POST", new TextEncoder().encode("plain text"), actorCookie,
      { "Content-Type": "image/jpeg" }), undefined);
    expect(fake.status).toBe(415);
    const uploadedDocument = await uploadMedia(request(mediaPath, "POST", new TextEncoder().encode("# Catatan\n"),
      actorCookie, { "X-Filename": "catatan.md" }), undefined);
    expect(uploadedDocument.status).toBe(202);
    const uploadedNote = await readyMedia((await uploadedDocument.json()).id);
    expect(uploadedNote).toMatchObject({ kind: "file", mimeType: "text/markdown" });
    const downloaded = await deliver(request(uploadedNote.url, "GET"), context({ path: uploadedNote.storagePath.split("/") }));
    expect(downloaded.headers.get("Content-Disposition")).toContain("attachment");
    expect(downloaded.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(await downloaded.text()).toBe("# Catatan\n");

    const svg = new TextEncoder().encode('<svg width="20" height="20"><rect width="20" height="20" fill="blue"/></svg>');
    expect((await uploadMedia(request(mediaPath, "POST", svg), undefined)).status).toBe(415);
    const admin = await account(capabilities, true);
    const vector = await uploadMedia(request(mediaPath, "POST", svg, admin), undefined);
    expect(vector.status).toBe(202);
    expect((await readyMedia((await vector.json()).id)).mimeType).toBe("image/webp");

    await getDb().update(media).set({ unreferencedAt: sql`now() - interval '31 days'` }).where(eq(media.id, id));
    const orphan = () => listMedia(request(mediaPath + "?orphan=true", "GET"), undefined);
    expect((await (await orphan()).json()).map((row: { id: string }) => row.id)).toContain(id);
    const post = await newPost({
      contentJson: document({ type: "resizableImage", attrs: { mediaId: id, src: "https://example.invalid/image.jpg" } }),
    });
    expect(post.contentHtml).toContain('src="/uploads/');
    expect(post.contentHtml).not.toContain("example.invalid");
    const missingAlt = await publish(request(postPath(post.id, "publish"), "POST", { version: 1 }), context({ id: post.id }));
    expect(await missingAlt.json()).toEqual({ error: "ALT_REQUIRED" });
    expect(await getDb().select().from(postMedia).where(eq(postMedia.postId, post.id))).toHaveLength(1);
    expect((await (await orphan()).json()).map((row: { id: string }) => row.id)).not.toContain(id);
    expect((await deleteMedia(request(mediaPath + "/" + id, "DELETE"), context({ id }))).status).toBe(409);
    expect((await deleteMedia(request(mediaPath + "/" + id + "?force=true", "DELETE", undefined, admin), context({ id }))).status).toBe(204);
    const [updated] = await getDb().select().from(posts).where(eq(posts.id, post.id));
    expect(updated.contentHtml).not.toContain("<img");
    expect(await getDb().select().from(postMedia).where(eq(postMedia.postId, post.id))).toHaveLength(0);
  }, 60_000);

  it("mendekode HEIC (HEVC) dan hanya menyajikan WebP tanpa metadata", async () => {
    const source = await readFile("tests/fixtures/color-sample.heic");
    expect((await sharp(source).metadata()).compression).toBe("hevc");
    const upload = await uploadMedia(request(mediaPath, "POST", source, actorCookie, { "X-Filename": "synthetic.heic" }), undefined);
    expect(upload.status, await upload.clone().text()).toBe(202);
    const result = await readyMedia((await upload.json()).id);
    const metadata = await sharp(join(directory!, result.storagePath)).metadata();
    expect(metadata).toMatchObject({ format: "webp", width: 64, height: 32 });
    expect(metadata.exif).toBeUndefined();
  }, 30_000);

  it("melanjutkan video tus, melindungi owner, dan menyajikan Range", async () => {
    const video = await readFile("tests/fixtures/color-sample.mp4");
    const oversize = await tusCreate(request(uploader, "POST", undefined, actorCookie, {
      ...tusHeaders, "Upload-Length": "95000001",
    }), context({}));
    expect(oversize.status).toBe(413);
    const create = await tusCreate(request(uploader, "POST", undefined, actorCookie, {
      ...tusHeaders, "Upload-Length": String(video.length),
    }), context({}));
    expect(create.status, await create.clone().text()).toBe(201);
    const location = create.headers.get("Location")!;
    const key = location.split("/").at(-1)!;
    const params = context({ upload: [key] });
    const chunk = (offset: number, bytes: Uint8Array) => tusPatch(request(location, "PATCH", bytes, actorCookie, {
      ...tusHeaders, "Content-Type": "application/offset+octet-stream", "Upload-Offset": String(offset),
    }), params);
    const first = await chunk(0, video.subarray(0, 128));
    expect(first.status, await first.clone().text()).toBe(204);
    const head = await tusHead(request(location, "HEAD", undefined, actorCookie, tusHeaders), params);
    expect(head.headers.get("Upload-Offset")).toBe("128");
    const another = await account();
    expect((await tusHead(request(location, "HEAD", undefined, another, tusHeaders), params)).status).toBe(404);
    const finished = await chunk(128, video.subarray(128));
    expect(finished.status, await finished.clone().text()).toBe(204);
    const id = finished.headers.get("X-Media-Id")!;
    const asset = await readyMedia(id);
    expect(asset.mimeType).toBe("video/mp4");
    expect(asset.originalName).toMatch(/^video_\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}(?:_\d+)?\.mp4$/);
    expect(asset.storagePath.split("/").at(-1)).toBe(asset.originalName);
    if (spawnSync("ffmpeg", ["-version"]).status === 0) {
      expect(asset.posterPath).toMatch(/-poster\.webp$/);
      expect((await sharp(join(directory!, asset.posterPath)).metadata()).format).toBe("webp");
    } else {
      expect(asset.posterPath).toBeNull();
    }
    const response = await deliver(request(asset.url, "GET", undefined, actorCookie, { Range: "bytes=0-7" }),
      context({ path: asset.storagePath.split("/") }));
    expect(response.status).toBe(206);
    expect(response.headers.get("Content-Range")).toBe("bytes 0-7/" + video.length);
    expect(Buffer.from(await response.arrayBuffer())).toEqual(video.subarray(0, 8));
    const end = await tusHead(request(location, "HEAD", undefined, actorCookie, tusHeaders), params);
    expect(end.headers.get("Upload-Offset")).toBe(String(video.length));
  }, 40_000);
});

describe("Scheduler publikasi dan sosial", () => {
  const route = "/api/admin/scheduler";

  it("memigrasikan 18 template bawaan, mengizinkan edit, dan menolak hapus", async () => {
    const db = getDb();
    const templates = (await db.select().from(schedulerRules)).filter((rule) => rule.templateNumber !== null)
      .sort((left, right) => left.templateNumber! - right.templateNumber!);
    expect(templates.map(({ name }) => name)).toEqual(Array.from({ length: 18 }, (_, index) => "Scheduler " + (index + 1)));
    expect(templates.every(({ hour, minute, active, target }) => hour === 9 && minute === 0 && !active && target === "publish")).toBe(true);
    expect(templates.slice(0, 2).map(({ schedule }) => schedule)).toEqual(Array.from({ length: 2 }, () => ({
      frequency: "daily", slots: [{ hour: 9, minute: 0 }],
    })));
    expect(templates.slice(2, 14).map(({ dayMode, schedule }) => [dayMode, schedule])).toEqual(
      [1, 2, 3, 4, 5, 6, 0, 1, 2, 3, 4, 5].map((day, index) => [index < 5 ? "weekday" : index < 7 ? "weekend" : "daily",
        { frequency: "weekly", slots: [{ day, hour: 9, minute: 0 }] }]),
    );
    expect(templates.slice(14).map(({ schedule }) => schedule)).toEqual([1, 10, 20, 30].map((date) => ({
      frequency: "monthly", slots: (date === 30 ? [30, 31] : [date]).map((day) => ({ date: day, hour: 9, minute: 0 })),
    })));
    const manager = await account([...capabilities, "settings:manage"]);
    const template = templates[17];
    const remove = await scheduler(request(route, "POST", { action: "delete", id: template.id }, manager), undefined);
    expect(remove.status).toBe(409);
    const update = await scheduler(request(route, "POST", {
      action: "save", id: template.id, rule: { ...template, name: "Template bulanan uji" },
    }, manager), undefined);
    expect(update.status).toBe(200);
    expect(await update.json()).toMatchObject({ id: template.id, templateNumber: 18, name: "Template bulanan uji" });
  });

  it("mengalokasikan slot WIB dan menghormati rule yang dijeda", async () => {
    expect(nextRuleSlot({ days: [1], hour: 8, minute: 15 }, new Date("2026-12-04T10:00:00Z")).toISOString())
      .toBe("2026-12-07T01:15:00.000Z");
    const after = new Date("2026-12-04T03:00:00Z");
    const first = { days: [1, 2, 3, 4, 5], hour: 8, minute: 0 };
    expect(nextRuleSlot({ ...first, schedule: { frequency: "daily", slots: [{ hour: 8, minute: 0 }, { hour: 13, minute: 15 }] } }, after))
      .toEqual(new Date("2026-12-04T06:15:00Z"));
    expect(nextRuleSlot({ ...first, schedule: { frequency: "weekly", slots: [{ day: 1, hour: 8, minute: 0 }] } }, after))
      .toEqual(new Date("2026-12-07T01:00:00Z"));
    expect(nextRuleSlot({ ...first, schedule: { frequency: "once", date: "2026-12-04", hour: 8, minute: 0 } }, after))
      .toBeUndefined();
    const db = getDb();
    expect((await db.select({ name: schedulerRules.name }).from(schedulerRules)).map(({ name }) => name))
      .toEqual(expect.arrayContaining(["Scheduler 1", "Scheduler 2", "Scheduler 3", "Scheduler 4"]));
    const manager = await account([...capabilities, "settings:manage"]);
    const rule = { name: "Pagi", active: true, target: "publish", days: [1], hour: 8, minute: 15, format: "post", platforms: [] };
    const updateRule = (fields: object) => scheduler(request(route, "POST", fields, manager), undefined);
    const article = await newPost({ contentJson: document(paragraph("Tayang melalui scheduler.")) });
    const created = await updateRule({ action: "save", rule });
    expect(created.status).toBe(200);
    const { id } = await created.json();
    const assigned = await updateRule({ action: "assign", id, postId: article.id });
    expect(assigned.status).toBe(200);
    const task = await assigned.json();
    const settingsOnly = await account(["settings:manage"]);
    const unauthorizedChange = await scheduler(request(route, "POST", { action: "save", id, rule: { ...rule, minute: 20 } }, settingsOnly), undefined);
    expect(unauthorizedChange.status).toBe(403);
    expect((await updateRule({ action: "save", id, rule: { ...rule, active: false } })).status).toBe(200);
    const due = () => db.update(schedulerTasks).set({ dueAt: new Date(0) }).where(eq(schedulerTasks.id, task.id));
    const getStatus = async () => (await db.select({ status: posts.status }).from(posts).where(eq(posts.id, article.id)))[0].status;
    await due();
    await runSchedulerTask(task.id);
    expect(await getStatus()).toBe("draft");
    expect((await updateRule({ action: "save", id, rule })).status).toBe(200);
    await due();
    await worker!.send(jobNames.scheduler, { id: task.id });
    await expect.poll(getStatus, { timeout: 8000 }).toBe("published");
    expect((await db.select().from(schedulerTasks).where(eq(schedulerTasks.id, task.id)))[0])
      .toMatchObject({ attempts: 1, status: "published" });
    const response = await notifications(request("/api/admin/notifications", "GET", undefined, manager), undefined);
    const { items } = await response.json();
    const feed = items.filter((item: { title: string }) => item.title === article.title);
    expect(feed).toEqual([
      expect.objectContaining({ kind: "published", rule: "Pagi", airingAt: expect.any(String), unread: true }),
      expect.objectContaining({ kind: "scheduled", rule: "Pagi", airingAt: task.dueAt, unread: true }),
    ]);
  });

  it("membatasi feed lonceng, mengurutkannya menurut waktu, dan menyimpan status baca per akun", async () => {
    const article = await newPost();
    const firstAccount = await account(["post:read"]);
    const secondAccount = await account(["post:read"]);
    const rows = await getDb().insert(dashboardNotifications).values(
      [6, 1, 5, 4, 3, 2].map(day => ({
        kind: "scheduled" as const,
        title: `Notifikasi feed ${day}`,
        postId: article.id,
        createdAt: new Date(Date.UTC(2099, 0, day)),
      })),
    ).returning({ id: dashboardNotifications.id });
    const endpoint = "/api/admin/notifications";
    const load = async (cookie = firstAccount) => {
      const response = await notifications(request(endpoint + "?limit=5", "GET", undefined, cookie), undefined);
      expect(response.status).toBe(200);
      return response.json();
    };
    const mark = (body: object) => markNotifications(request(endpoint, "PATCH", body, firstAccount), undefined);

    const recent = await load();
    expect(recent.items.map((item: { title: string }) => item.title)).toEqual(
      [6, 5, 4, 3, 2].map(day => `Notifikasi feed ${day}`),
    );
    expect(recent.next).toBeNull();
    expect((await mark({ id: String(rows[0].id) })).status).toBe(200);
    const single = await load();
    expect(single.unread).toBe(recent.unread - 1);
    expect(single.items[0].unread).toBe(false);
    expect(single.items[1].unread).toBe(true);
    expect((await mark({ all: true })).status).toBe(200);
    expect((await load()).unread).toBe(0);
    expect((await load(secondAccount)).items[0].unread).toBe(true);
  });

  it("mengirim satu payload webhook terautentikasi untuk beberapa platform", async () => {
    const db = getDb();
    const article = await newPost({ contentJson: document(paragraph("Posting sosial.")) });
    expect((await publish(request(postPath(article.id, "publish"), "POST", { version: article.version }), context({ id: article.id }))).status).toBe(200);
    vi.stubEnv("SOCIAL_WEBHOOK_URL", "https://webhook.example.test/posts");
    vi.stubEnv("SOCIAL_WEBHOOK_TOKEN", "scheduler-test-token");
    const fetchOriginal = globalThis.fetch;
    const outbound = vi.fn(async () => new Response(null, { status: 202 }));
    const stub = vi.spyOn(globalThis, "fetch").mockImplementation((url, options) =>
      String(url) === "https://webhook.example.test/posts" ? outbound() : fetchOriginal(url, options));
    try {
      const response = await schedulerSocial(request(route + "/social", "POST", {
        postId: article.id, format: "story", platforms: ["instagram", "threads", "instagram"],
        date: "2099-12-01", time: "14:30",
      }), undefined);
      expect(response.status).toBe(202);
      const task = await response.json();
      expect(task.dueAt).toBe("2099-12-01T07:30:00.000Z");
      await db.update(schedulerTasks).set({ dueAt: new Date(0) }).where(eq(schedulerTasks.id, task.id));
      await Promise.all([runSchedulerTask(task.id), runSchedulerTask(task.id)]);
      expect(outbound).toHaveBeenCalledTimes(1);
      const [, options] = stub.mock.calls.find(([target]) => String(target) === "https://webhook.example.test/posts")!;
      expect(options?.headers).toMatchObject({ Authorization: "Bearer scheduler-test-token", "Idempotency-Key": task.id });
      expect(JSON.parse(String(options?.body))).toMatchObject({
        id: task.id, url: origin + "/p/" + article.permalink, format: "story", platforms: ["instagram", "threads"],
      });
      expect((await db.select().from(schedulerTasks).where(eq(schedulerTasks.id, task.id)))[0].status).toBe("dispatched");

      const [both] = await db.insert(schedulerTasks).values({
        postId: article.id, actorId: task.actorId, target: "social", format: "both",
        platforms: ["instagram"], dueAt: new Date(0),
      }).returning();
      await runSchedulerTask(both.id);
      const sent = stub.mock.calls.filter(([target]) => String(target) === "https://webhook.example.test/posts").slice(1);
      expect(sent.map(([, options]) => JSON.parse(String(options?.body)).format)).toEqual(["post", "story"]);
      expect(sent.map(([, options]) => new Headers(options?.headers).get("Idempotency-Key")))
        .toEqual([both.id + "-post", both.id + "-story"]);
    } finally {
      stub.mockRestore();
      vi.stubEnv("SOCIAL_WEBHOOK_URL", undefined);
      vi.stubEnv("SOCIAL_WEBHOOK_TOKEN", undefined);
    }
  });
});

it("memilih slot bulanan dan tahunan dalam WIB serta melewati tanggal yang tidak ada", async () => {
  const { nextRuleSlot, ruleInput } = await import("../../src/lib/scheduler-input");
  const base = { name: "Kalender", days: [], hour: 9, minute: 0, target: "social", active: true, platforms: ["instagram"], format: "both" };
  const monthly = ruleInput.parse({ ...base, schedule: { frequency: "monthly", slots: [{ date: 31, hour: 9, minute: 0 }] } });
  expect(nextRuleSlot(monthly, new Date("2027-01-31T02:00:00Z"))?.toISOString()).toBe("2027-03-31T02:00:00.000Z");
  const yearly = ruleInput.parse({ ...base, schedule: { frequency: "yearly", slots: [
    { month: 2, date: 29, hour: 9, minute: 0 }, { month: 10, date: 2, hour: 8, minute: 30 },
  ] } });
  expect(nextRuleSlot(yearly, new Date("2027-11-01T00:00:00Z"))?.toISOString()).toBe("2028-02-29T02:00:00.000Z");
});
