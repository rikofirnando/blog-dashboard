import { createHash, randomUUID } from "node:crypto";
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { getDb, getPool } from "../../src/db/client";
import { categories, comments, permissions, posts, sessions, userPermissions, users } from "../../src/db/schema";
import { permissionCatalog } from "../../src/lib/permissions";
import { moderationInput } from "../../src/lib/public-input";
import { requireSession } from "../../src/server/auth/session";
import { markNotificationsRead, readNotifications } from "../../src/server/services/dashboard-notifications";
import { digest, newToken } from "../../src/server/auth/crypto";
import { commentSettings, likeComment, moderate, readComments, submitComment, verifyTurnstile } from "../../src/server/services/comments";
import { issueCommentChallenge } from "../../src/server/services/comment-challenge";
import { browsePosts, readPublicArticle } from "../../src/server/services/public-blog";
import { stopJobClient } from "../../src/worker/queues";

let container: StartedPostgreSqlContainer | undefined;
let token: string;
let articleId: string;
let categoryId: string;
const identity = { ipHash: "fixture-ip", userAgent: null };
const human = vi.fn(async () => {});
const data = { post: "kompas-publik", name: "Pembaca", email: "pembaca@example.com", body: "Terima kasih.", anonymous: false,
  company: "", turnstile: "fixture" };

function send(overrides: Partial<typeof data> & { parentId?: string } = {}, visitor = randomUUID(),
  details = { ...identity, ipHash: randomUUID() }, age = 4000, verify = human) {
  const input = { ...data, ...overrides };
  return submitComment({ ...input, challenge: issueCommentChallenge(input.post, visitor, Date.now() - age) }, details, visitor, verify);
}

beforeAll(async () => {
  container = await new PostgreSqlContainer("postgres:16-alpine").start();
  vi.stubEnv("DATABASE_URL", container.getConnectionUri());
  vi.stubEnv("APP_URL", "https://blog.test");
  vi.stubEnv("AUTH_SECRET", "fixture-for-comment-hashing-only");
  vi.stubEnv("TURNSTILE_SITE_KEY", "fixture-site");
  vi.stubEnv("TURNSTILE_SECRET_KEY", "fixture-secret");
  await migrate(getDb(), { migrationsFolder: "./drizzle" });
  const db = getDb();
  await db.insert(permissions).values(permissionCatalog.map(([code, description]) => ({ code, description })));
  const [author] = await db.insert(users).values({ name: "Redaksi", email: "writer@example.com" }).returning();
  token = newToken();
  await db.insert(sessions).values({ id: digest(token), userId: author.id, expiresAt: new Date(Date.now() + 3600_000) });
  await db.insert(userPermissions).values({ userId: author.id, permission: "comment:moderate" });
  const [category] = await db.insert(categories).values({ name: "Panduan", slug: "panduan" }).returning();
  categoryId = category.id;
  const [article] = await db.insert(posts).values({
    permalink: data.post, title: "Kompas otomasi", status: "published", publishedAt: new Date(), categoryId,
    excerpt: "Gunakan kompas untuk otomasi.", contentJson: { type: "doc" }, contentHtml: "<p>Kompas</p>",
  }).returning();
  articleId = article.id;
}, 120_000);

afterAll(async () => {
  try { await stopJobClient(); if (container) await getPool().end(); }
  finally { await container?.stop(); vi.unstubAllEnvs(); }
}, 30_000);

it("mencari artikel terbit dengan FTS, highlight dan fallback trigram", async () => {
  const db = getDb();
  await db.insert(posts).values(["draft", "scheduled"].map((status) => ({ title: "Kompas tersembunyi", permalink: "kompas-" + status,
    status, publishedAt: new Date(Date.now() + 3600_000), contentJson: { type: "doc" }, contentHtml: "<p>Latar</p>" })));
  const result = await browsePosts({ search: "kompas", category: categoryId });
  expect(result.count).toBe(1);
  expect(result.rows[0].highlighted).toMatch(/⟦kompas⟧/i);
  expect((await browsePosts({ search: "kompa otomasi" })).rows[0].permalink).toBe(data.post);
  expect(await readPublicArticle("kompas-scheduled")).toBeUndefined();
});

it("menyaring spam, memoderasi komentar, dan menjaga privasi dalam thread", async () => {
  for (const body of ["4nj1ng!", "b@bi", "g0bl0k", "daftar slot gacor", "sh!t click here to claim",
    "Kill all people", "<script>Example</script>", "xxxxxxxxxxxx", "asdfqwerasdf", "https://slot-bonus.example sekarang"]) {
    await expect(send({ body })).rejects.toMatchObject({ status: 422, body: { error: "COMMENT_CONTENT_REJECTED" } });
  }
  await expect(send({ email: "reader@mailinator.com" })).rejects.toMatchObject({ status: 422 });
  const filtered = await getDb().select().from(comments).where(eq(comments.postId, articleId));
  expect(filtered).toHaveLength(11);
  expect(filtered.every(({ status, filtered }) => status === "spam" && filtered)).toBe(true);
  const clean = { body: "Terima kasih, panduan pemasangan sangat jelas." };
  await expect(send(clean)).resolves.toBe("pending");
  await expect(send(clean)).rejects.toMatchObject({ status: 409, body: { error: "COMMENT_DUPLICATE" } });
  await expect(readComments(data.post)).resolves.toHaveLength(0);
  await expect(send({ name: "", email: "anonim@example.com", body: "Masukan dari pembaca." })).resolves.toBe("pending");
  const actor = await requireSession(token);
  const feed = await readNotifications(actor, { unread: "true" });
  expect(feed).toMatchObject({ unread: 2, items: [
    { kind: "pending", title: "Kompas otomasi", actorName: "Anonim", snippet: "Masukan dari pembaca." },
    { kind: "pending", title: "Kompas otomasi", actorName: "Pembaca", snippet: clean.body },
  ] });
  const ordinaryUser = { ...actor, permissions: [] };
  await markNotificationsRead(ordinaryUser, { all: true });
  expect((await readNotifications(ordinaryUser, { unread: "false" })).items).toEqual([]);
  expect((await readNotifications(actor, { unread: "true" })).unread).toBe(2);
  await markNotificationsRead(actor, { id: feed.items[0].id });
  expect((await readNotifications(actor, { unread: "true" })).items).toHaveLength(1);
  await markNotificationsRead(actor, { all: true });
  expect((await readNotifications(actor, { unread: "true" })).unread).toBe(0);

  const pending = await getDb().select().from(comments).where(eq(comments.status, "pending"));
  const root = pending.find((row) => row.authorName === "Anonim")!;
  expect(root.authorEmail).toBeNull();
  await moderate(token, { action: "status", ids: pending.map((row) => row.id), status: "approved" }, identity);
  await moderate(token, { action: "settings", mode: "auto", cooldownSeconds: 45, words: [], domains: [] }, identity);
  await expect(send({ parentId: root.id, email: "balasan@example.com" })).resolves.toBe("approved");
  const reply = (await readComments(data.post)).find((row) => row.parentId === root.id)!;
  await moderate(token, { action: "reply", id: reply.id, body: "Balasan redaksi" }, identity);
  const published = await readComments(data.post);
  expect(published).toHaveLength(4);
  expect(published.some((row) => row.writer && row.parentId === reply.id)).toBe(true);
  expect(JSON.stringify(published)).not.toContain(data.email);
  const visitor = randomUUID();
  const reaction = { post: data.post, id: reply.id, liked: true };
  await expect(likeComment(reaction, identity, visitor)).resolves.toEqual({ likes: 1, liked: true });
  await expect(likeComment(reaction, identity, visitor)).resolves.toEqual({ likes: 1, liked: true });
  expect((await readComments(data.post, visitor)).find((row) => row.id === reply.id)).toMatchObject({ liked: true, likes: 1 });
  await moderate(token, { action: "status", ids: [root.id], status: "hidden" }, identity);
  await expect(readComments(data.post)).resolves.toHaveLength(1);
  await moderate(token, { action: "status", ids: [root.id], status: "approved" }, identity);

  await getDb().update(posts).set({ commentMode: "disallow_show" }).where(eq(posts.id, articleId));
  expect(await readComments(data.post)).toHaveLength(4);
  await expect(send({ email: "closed@example.com" })).rejects.toMatchObject({ status: 409 });
  await moderate(token, { action: "delete", ids: [root.id] }, identity);
  await expect(readComments(data.post)).resolves.toHaveLength(1);
  await getDb().update(posts).set({ commentMode: "disallow_hide" }).where(eq(posts.id, articleId));
  await expect(readComments(data.post)).rejects.toMatchObject({ status: 404 });
});

it("menampilkan komentar terbaru pada artikel yang sudah melewati batas daftar", async () => {
  const db = getDb();
  const permalink = "komentar-ramai";
  const [article] = await db.insert(posts).values({ permalink, title: "Artikel ramai", status: "published",
    publishedAt: new Date(), contentJson: { type: "doc" }, contentHtml: "<p>Contoh</p>" }).returning();
  const [parent] = await db.insert(comments).values({ postId: article.id, authorName: "Pembaca awal",
    authorEmail: "awal@example.com", body: "Komentar induk.", status: "approved", createdAt: new Date(0) }).returning();
  await db.insert(comments).values(Array.from({ length: 501 }, (_, index) => ({
    postId: article.id, authorName: "Pembaca", authorEmail: "pembaca@example.com", status: "approved",
    body: "Komentar lama " + index, createdAt: new Date(index + 1000),
  })));
  await expect(send({ post: permalink, body: "Balasan terbaru.", parentId: parent.id,
    email: "ramai@example.com" })).resolves.toBe("approved");
  const results = await readComments(permalink);
  expect(results[0].id).toBe(parent.id);
  expect(results.at(-1)?.body).toBe("Balasan terbaru.");
});

it("memvalidasi waktu, menerapkan cooldown, dan mengabaikan honeypot sebelum Turnstile", async () => {
  const metadata = { ...identity, ipHash: randomUUID() };
  const check = vi.fn(async () => {});
  await expect(send({ company: "fixture bot" }, randomUUID(), metadata, 4000, check)).resolves.toBe("received");
  await expect(send({}, randomUUID(), metadata, 1000, check))
    .rejects.toMatchObject({ status: 422, body: { error: "COMMENT_TOO_FAST" } });
  expect(check).not.toHaveBeenCalled();
  const [post] = await getDb().insert(posts).values({ permalink: "batas-komentar", title: "Batas komentar",
    status: "published", publishedAt: new Date(), contentJson: { type: "doc" }, contentHtml: "<p>Contoh</p>" }).returning();
  const visitor = randomUUID();
  const payload = { post: post.permalink, email: "limit@example.com", body: "Komentar sah." };
  await expect(send(payload, visitor, metadata)).resolves.toBe("approved");
  const other = { ...payload, body: "Percobaan kedua." };
  await expect(send({ ...other, email: "other@example.com" }, randomUUID(), metadata)).rejects.toMatchObject({ status: 429 });
  await expect(send({ ...other, email: "other@example.com" }, visitor)).rejects.toMatchObject({ status: 429 });
  await expect(send(other)).rejects.toMatchObject({ status: 429 });
});

it("memverifikasi proof-of-work saat Turnstile tidak dikonfigurasi", async () => {
  const visitor = randomUUID();
  const post = "batas-komentar";
  const challenge = issueCommentChallenge(post, visitor, Date.now() - 4000);
  const proofMatches = (nonce: number) => createHash("sha256").update(challenge + ":" + nonce).digest("hex").startsWith("000");
  const payload = { ...data, post, challenge, body: "Komentar dengan tantangan alternatif.", email: "proof@example.com" };
  const details = { ...identity, ipHash: randomUUID() };
  vi.stubEnv("TURNSTILE_SITE_KEY", "");
  try {
    await expect(submitComment(payload, details, visitor)).rejects.toMatchObject({ body: { error: "COMMENT_PROOF_FAILED" } });
    let nonce = 0;
    while (!proofMatches(nonce)) nonce++;
    await expect(submitComment({ ...payload, proof: String(nonce) }, details, visitor)).resolves.toBe("approved");
  } finally { vi.stubEnv("TURNSTILE_SITE_KEY", "fixture-site"); }
});

it("menerima email pengunjung yang pernah disetujui dari browser yang sama", async () => {
  const [post] = await getDb().insert(posts).values({ permalink: "email-tepercaya", title: "Email tepercaya",
    status: "published", publishedAt: new Date(), contentJson: { type: "doc" }, contentHtml: "<p>Contoh</p>" }).returning();
  const visitor = randomUUID();
  const payload = { post: post.permalink, email: "tepercaya@example.com" };
  await moderate(token, { action: "reset_settings" }, identity);
  await moderate(token, { action: "settings", antiBot: false, cooldownSeconds: 0 }, identity);
  await expect(send({ ...payload, body: "Komentar pertama." }, visitor)).resolves.toBe("pending");
  const [saved] = await getDb().select().from(comments).where(eq(comments.postId, post.id));
  await moderate(token, { action: "status", ids: [saved.id], status: "approved" }, identity);
  await moderate(token, moderationInput.parse({ action: "settings", mode: "trusted" }), identity);
  expect(await commentSettings()).toMatchObject({ antiBot: false, cooldownSeconds: 0, mode: "trusted" });
  await expect(send({ ...payload, body: "Lanjutan dari browser tepercaya." }, visitor)).resolves.toBe("approved");
  await expect(send({ ...payload, body: "Komentar dari browser lain." })).resolves.toBe("pending");
  await moderate(token, { action: "settings", mode: "closed" }, identity);
  await expect(send({ ...payload, body: "Komentar setelah ditutup." }, visitor))
    .rejects.toMatchObject({ body: { error: "COMMENTS_CLOSED" } });
  await moderate(token, { action: "reset_settings" }, identity);
  expect(await commentSettings()).toMatchObject({ mode: "manual", cooldownSeconds: 30, minLength: 3, maxLength: 1000 });
});

it("memvalidasi hostname, action, dan hasil Siteverify", async () => {
  vi.stubEnv("TURNSTILE_SECRET_KEY", "fixture-secret");
  const network = vi.fn().mockResolvedValueOnce(Response.json({ success: true, hostname: "blog.test", action: "comment" }))
    .mockResolvedValueOnce(Response.json({ success: true, hostname: "other.test", action: "comment" }));
  vi.stubGlobal("fetch", network);
  try {
    await expect(verifyTurnstile("fixture")).resolves.toBeUndefined();
    await expect(verifyTurnstile("fixture")).rejects.toMatchObject({ status: 422 });
  } finally { vi.unstubAllGlobals(); }
});
