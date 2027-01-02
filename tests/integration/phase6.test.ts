import { GET as exportStats } from "../../src/app/api/admin/stats/export/route";
import { jakartaDay } from "../../src/lib/public-engagement";
import nodemailer from "nodemailer";
import { POST as postEngagement } from "../../src/app/api/public/engagement/route";
import { GET as getSubmission, POST as postSubmission } from "../../src/app/api/public/submissions/route";
import { PATCH as patchSubmission } from "../../src/app/api/admin/submissions/route";
import { dashboard, getSiteProfile, saveSiteProfile } from "../../src/server/services/admin-workspace";
import { publicationDetail, publicationReport, publicationStats } from "../../src/server/services/publication-stats";
import { createHash, randomUUID } from "node:crypto";
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import { eq, like } from "drizzle-orm";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { getDb, getPool } from "../../src/db/client";
import { articleHourlyViews, articleReactions, articleVisits, authRateLimits, categories, comments, dashboardNotifications, permissions, postRedirects, posts, postTags, publicSubmissions, sessions, tags, userPermissions, users } from "../../src/db/schema";
import { PAGE_SIZE } from "../../src/lib/pagination";
import { permissionCatalog } from "../../src/lib/permissions";
import { moderationInput } from "../../src/lib/public-input";
import { requireSession } from "../../src/server/auth/session";
import { markNotificationsRead, readNotifications } from "../../src/server/services/dashboard-notifications";
import { digest, newToken } from "../../src/server/auth/crypto";
import { commentSettings, likeComment, moderate, readComments, submitComment, verifyTurnstile } from "../../src/server/services/comments";
import { issueCommentChallenge } from "../../src/server/services/comment-challenge";
import { browsePosts, hasPublicArticleViews, publicBlogCategories, publicBlogTags, publicPostCount, publicCategoryPreviews, readPublicArticle, sitemapItems } from "../../src/server/services/public-blog";
import { notifySubmission, saveSubmissionDelivery, submissionDeliverySettings } from "../../src/server/services/submission-delivery";
import { siteProfileInput } from "../../src/lib/admin-input";
import { otpSettingsView, saveOtpSettings } from "../../src/server/services/otp-settings";
import { managePractice } from "../../src/server/services/practice-administration";
import { readPracticeSettings } from "../../src/server/services/practice/workspace";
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
  await db.insert(permissions).values(permissionCatalog.map(([code, description]) => ({ code, description }))).onConflictDoNothing();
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
  await markNotificationsRead(actor, { hideRead: true }, identity);
  expect((await readNotifications(actor, { unread: "false", type: "comment", q: "Kompas" }, true)).total).toBe(0);
  const anotherReader = { ...actor, id: randomUUID() };
  expect((await readNotifications(anotherReader, { unread: "false", type: "comment", q: "Kompas" }, true)).total).toBe(2);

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

const origin = "https://blog.test";
function publicRequest(path: string, cookie = "", body?: object) {
  return new Request(origin + path, { method: body ? "POST" : "GET",
    headers: { Origin: origin, Cookie: cookie, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
}

it("mencatat view berulang, pembaca unik, dan satu reaksi yang dapat diganti", async () => {
  const endpoint = "/api/public/engagement";
  const fingerprint = "8".repeat(64);
  const view = { action: "view", post: articleId, fingerprint };
  const first = await postEngagement(publicRequest(endpoint, "", view), undefined);
  expect(first.status).toBe(200);
  const cookie = first.headers.get("Set-Cookie")!.split(";")[0];
  const concurrent = await Promise.all(Array.from({ length: 5 }, () =>
    postEngagement(publicRequest(endpoint, cookie, view), undefined)));
  expect(concurrent.map(({ status }) => status)).toEqual([200, 200, 200, 200, 200]);
  for (const reaction of ["like", "like", "love"]) {
    const response = await postEngagement(publicRequest(endpoint, cookie, { ...view, action: "react", reaction,
      fingerprint: reaction === "love" ? "9".repeat(64) : fingerprint }), undefined);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ selected: reaction, counts: { [reaction]: 1 } });
  }
  const removed = await postEngagement(publicRequest(endpoint, cookie, { ...view, action: "react", reaction: null }), undefined);
  expect(await removed.json()).toEqual({ selected: null, counts: {} });
  const actor = { ...await requireSession(token), isSuperAdmin: true };
  const stats = await publicationStats(actor, { status: "published" });
  expect(stats.rows.find(({ id }) => id === articleId)).toMatchObject({ views: 6, readers: 1 });
  const day = jakartaDay(new Date());
  const hourly = await publicationStats(actor, { year: day.slice(0, 4), month: day.slice(5, 7), bucket: day });
  expect(hourly.hourlyViews?.reduce((total, row) => total + row.views, 0)).toBe(6);
  const overview = await dashboard(actor);
  expect(overview.popular[0]).toMatchObject({ id: articleId, views: 6, reactions: 0 });
});

it("berbagi cooldown dan kuota WIB, menampilkan notifikasi, dan mengonfirmasi fallback balasan", async () => {
  vi.stubEnv("SMTP_URL", "");
  vi.stubEnv("SMTP_FROM", "");
  const fingerprint = "4".repeat(64);
  const path = "/api/public/submissions";
  let cookie = "";
  async function prepare(kind: "feedback" | "ad_request") {
    const time = Date.now();
    const clock = vi.spyOn(Date, "now").mockReturnValue(time - 4000);
    const initialized = await getSubmission(publicRequest(path + "?" + new URLSearchParams({ kind, fingerprint }), cookie), undefined);
    clock.mockRestore();
    expect(initialized.status).toBe(200);
    cookie = initialized.headers.get("Set-Cookie")?.split(";")[0] ?? cookie;
    const { challenge } = await initialized.json();
    let nonce = 0;
    while (!createHash("sha256").update(challenge + ":" + nonce).digest("hex").startsWith("000")) nonce++;
    return {
      challenge, proof: String(nonce), fingerprint, kind, company: "", name: "Pembaca", email: "pengirim@example.test",
      body: "Masukan ini untuk Blog Dashboard.", category: kind === "feedback" ? "Fitur Blog" : "right",
      ...(kind === "ad_request" && { phone: "081234567890" }),
    };
  }
  const data = await prepare("feedback");
  const send = (body: object) => postSubmission(publicRequest(path, cookie, body), undefined);
  const first = await send(data);
  expect(first.status).toBe(201);
  const { id } = await first.json();
  const repeated = await send(data);
  expect(repeated.status).toBe(429);
  expect(repeated.headers.get("Retry-After")).toBeTruthy();
  const ad = { ...await prepare("ad_request"), positions: ["right", "top"] };
  expect((await send(ad)).status).toBe(429);

  const actor = await requireSession(token);
  expect((await readNotifications(actor, { unread: "false" })).items.some(({ kind }) => kind === "feedback")).toBe(false);
  await getDb().insert(userPermissions).values({ userId: actor.id, permission: "feedback:manage" });
  const editor = await requireSession(token);
  expect((await readNotifications(editor, { unread: "false" })).items).toEqual(expect.arrayContaining([
    expect.objectContaining({ kind: "feedback", href: `/admin/feedback?focus=${id}#submission-${id}` }),
  ]));
  const replyId = randomUUID();
  const reply = (action: object) => patchSubmission(new Request(origin + "/api/admin/submissions", { method: "PATCH",
    headers: { Origin: origin, Cookie: "__Host-riko-session=" + token, "Content-Type": "application/json" },
    body: JSON.stringify({ id, replyId, ...action }),
  }), undefined);
  const manual = await reply({ action: "reply", channel: "email", body: "Terima kasih atas masukan." });
  expect(await manual.json()).toMatchObject({ delivery: "manual", href: expect.stringMatching(/^mailto:/) });
  const currentStatus = async () => (await getDb().select({ status: publicSubmissions.status }).from(publicSubmissions).where(eq(publicSubmissions.id, id)))[0].status;
  expect(await currentStatus()).toBe("new");
  expect((await reply({ action: "confirm-reply" })).status).toBe(200);
  expect(await currentStatus()).toBe("replied");

  for (const next of [ad, await prepare("feedback")]) {
    await getDb().update(authRateLimits).set({ lockedUntil: new Date(0) }).where(like(authRateLimits.key, "submission:%"));
    expect((await send(next)).status).toBe(201);
  }
  const [request] = await getDb().select().from(publicSubmissions).where(eq(publicSubmissions.kind, "ad_request"));
  expect(request).toMatchObject({ category: "right", positions: ["right", "top"] });
  const notices = await readNotifications({ ...editor, isSuperAdmin: true }, { unread: "false", type: "ad_request" }, true);
  expect(notices.items[0].positions).toEqual(["right", "top"]);
  const limit = await send(await prepare("feedback"));
  expect(limit.status).toBe(429);
  expect(await limit.json()).toMatchObject({ error: "DAILY_LIMIT", retryAfter: expect.any(Number) });
});


it("mengirim notifikasi dari worker ke kanal yang dikonfigurasi", async () => {
  vi.stubEnv("ENCRYPTION_KEY", "23".repeat(32));
  vi.stubEnv("SMTP_URL", "smtps://mail.example.test");
  vi.stubEnv("SMTP_FROM", "blog@example.test");
  const provider = vi.fn(async (...args: Parameters<typeof fetch>) => { void args; return new Response(null, { status: 200 }); });
  vi.stubGlobal("fetch", provider);
  const sendMail = vi.fn();
  const smtp = vi.spyOn(nodemailer, "createTransport")
    .mockImplementation(() => ({ sendMail }) as unknown as ReturnType<typeof nodemailer.createTransport>);
  try {
    const actor = await requireSession(token);
    await getDb().insert(userPermissions).values({ userId: actor.id, permission: "settings:manage" });
    await saveSubmissionDelivery(token, {
      email: "admin@example.test", telegramChat: "123456789", telegramToken: "123456789:" + "x".repeat(30),
      whatsappPhone: "6281234567890", whatsappSender: "123456789", whatsappToken: "test-token", whatsappTemplate: "blog_notification",
    }, identity);
    const [entry] = await getDb().select().from(publicSubmissions).where(eq(publicSubmissions.kind, "ad_request"));
    expect(entry).toBeDefined();
    await Promise.all([notifySubmission(entry.id, "email"), notifySubmission(entry.id, "telegram"), notifySubmission(entry.id, "whatsapp")]);
    expect(sendMail).toHaveBeenCalledWith(expect.objectContaining({ to: "admin@example.test", text: expect.stringContaining("/admin/ads?focus=") }));
    expect(provider.mock.calls.map(([url]) => new URL(String(url)).hostname).sort()).toEqual(["api.telegram.org", "graph.facebook.com"]);
  } finally {
    smtp.mockRestore();
    vi.unstubAllGlobals();
  }
});


it("menyimpan tiap bagian Pengaturan tanpa mengosongkan tab lainnya", async () => {
  const db = getDb();
  const [admin] = await db.insert(users).values({
    name: "Admin pengaturan", email: "settings-admin@example.test", isSuperAdmin: true, totpEnabled: true,
  }).returning();
  const settingsToken = newToken();
  await db.insert(sessions).values({ id: digest(settingsToken), userId: admin.id, expiresAt: new Date(Date.now() + 3600_000) });

  const profile = siteProfileInput.parse({
    title: "Identitas uji", description: "Profil yang harus tetap tersimpan", portfolio: "", linkedin: "", github: "",
  });
  const delivery = {
    email: "recipient@example.test", telegramChat: "", telegramToken: "",
    whatsappPhone: "", whatsappSender: "", whatsappToken: "", whatsappTemplate: "",
  };
  const lab = { intent: "settings", enabled: true, performanceEnabled: false } as const;
  const smtp = { channel: "email", host: "smtp.example.test", port: 587, secure: false, from: "otp@example.test", user: "", password: "" } as const;
  await saveSiteProfile(settingsToken, profile, identity);
  await saveSubmissionDelivery(settingsToken, delivery, identity);
  await managePractice(settingsToken, lab, identity);
  await saveOtpSettings(settingsToken, smtp, identity);

  await saveSiteProfile(settingsToken, { ...profile, title: "Identitas baru" }, identity);
  await expect(submissionDeliverySettings()).resolves.toMatchObject({ email: delivery.email });
  await expect(readPracticeSettings()).resolves.toMatchObject({ performanceEnabled: false });
  await expect(otpSettingsView(settingsToken)).resolves.toMatchObject({ smtp: { host: smtp.host } });

  await saveSubmissionDelivery(settingsToken, { ...delivery, email: "updated@example.test" }, identity);
  await managePractice(settingsToken, { ...lab, enabled: false }, identity);
  await expect(getSiteProfile()).resolves.toMatchObject({ title: "Identitas baru", description: profile.description });
  await expect(submissionDeliverySettings()).resolves.toMatchObject({ email: "updated@example.test" });
  await expect(otpSettingsView(settingsToken)).resolves.toMatchObject({ smtp: { host: smtp.host } });
});

it("mengurutkan arsip publik dari kunjungan dan waktu baca yang tersimpan", async () => {
  const db = getDb();
  const [category] = await db.insert(categories).values({ name: "Urutan", slug: "urutan" }).returning();
  const [short, popular, unread, draft] = await db.insert(posts).values(
    [1, 4, 8, 2].map((minutes, index) => ({
      title: "Panduan arsip " + index, permalink: "urutan-" + index, readingMinutes: minutes, categoryId: category.id,
      status: index === 3 ? "draft" as const : "published" as const, publishedAt: new Date(),
      contentJson: { type: "doc" }, contentHtml: "<p>Panduan arsip</p>",
    })),
  ).returning({ id: posts.id, permalink: posts.permalink });
  await db.insert(articleVisits).values([short, popular, draft].map((row, index) => ({
    postId: row.id, day: "2026-12-10", reader: "fixture", views: [1, 5, 20][index],
  })));
  await db.insert(articleReactions).values({ postId: popular.id, visitor: "fixture", reaction: "like" });
  const filter = { category: category.id, metrics: true } as const;
  const ranked = await browsePosts({ ...filter, sort: "popular" });
  expect(ranked.rows.map(({ permalink, views }) => [permalink, views])).toEqual([
    [popular.permalink, 5], [short.permalink, 1], [unread.permalink, null],
  ]);
  expect(ranked.rows.map(({ reactions }) => reactions)).toEqual([1, null, null]);
  const reading = await browsePosts({ ...filter, sort: "reading" });
  expect(reading.rows.map(({ permalink }) => permalink)).toEqual([short.permalink, popular.permalink, unread.permalink]);
  await expect(hasPublicArticleViews()).resolves.toBe(true);
  const [tag] = await db.insert(tags).values({ name: "Topik arsip", slug: "topik-arsip" }).returning();
  await db.insert(postTags).values([popular, draft].map(({ id }) => ({ postId: id, tagId: tag.id })));
  expect(await publicBlogTags()).toContainEqual({ name: tag.name, slug: tag.slug, count: 1 });
  expect(await publicPostCount()).toBe((await browsePosts()).count);
  const filtered = await browsePosts({ ...filter, tag: tag.id });
  expect(filtered.rows.map(row => row.id)).toEqual([popular.id]);
  const previews = (await publicCategoryPreviews()).filter(row => row.categorySlug === category.slug);
  expect(previews.map(row => row.id).sort()).toEqual([short.id, popular.id, unread.id].sort());
  expect(await publicBlogCategories()).toContainEqual({ slug: "urutan", name: "Urutan", count: 3 });
});

it("mencantumkan URL kanonis yang dapat dibuka di sitemap", async () => {
  const db = getDb();
  const publishedAt = new Date("2026-01-01T00:00:00Z");
  const updatedAt = new Date("2026-01-02T00:00:00Z");
  const [category] = await db.insert(categories).values({ name: "Kosong", slug: "sitemap-kosong" }).returning();
  const [thinTag] = await db.insert(tags).values({ name: "Tag tunggal", slug: "sitemap-tunggal" }).returning();
  const article = { title: "Kompas", status: "published" as const, publishedAt, updatedAt,
    contentJson: { type: "doc" }, contentHtml: "<p>Kompas</p>" };
  const [canonical] = await db.insert(posts).values([
    { ...article, permalink: "sitemap-kanonis", canonicalUrl: "https://blog.test/sitemap-kanonis.html" },
    { ...article, permalink: "sitemap-draf", status: "draft", categoryId: category.id },
    { ...article, permalink: "sitemap-noindex", noindex: true },
    { ...article, permalink: "sitemap-duplikat", canonicalUrl: "https://blog.test/p/sitemap-kanonis" },
    { ...article, permalink: "sitemap-redirect" },
    { ...article, permalink: "sitemap-alias.html" },
  ]).returning({ id: posts.id });
  await db.insert(postRedirects).values({ oldPermalink: "sitemap-redirect", postId: canonical.id });
  await db.insert(postTags).values({ postId: canonical.id, tagId: thinTag.id });

  const [articleDates] = await db.select({ updatedAt: posts.updatedAt }).from(posts).where(eq(posts.id, canonical.id));
  const sitemap = await sitemapItems();
  expect(sitemap.filter(({ url }) => url.includes("/sitemap-"))).toEqual([
    { url: "https://blog.test/p/sitemap-kanonis", lastModified: articleDates.updatedAt },
  ]);
});

it("membatasi hapus massal komentar dan memvalidasi konfirmasi serta jumlah", async () => {
  const { PATCH } = await import("../../src/app/api/admin/comments/route");
  const patch = (cookie: string, payload: object) => PATCH(new Request("https://blog.test/api/admin/comments", {
    method: "PATCH", headers: { Origin: "https://blog.test", Cookie: "__Host-riko-session=" + cookie, "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  }), {});
  const db = getDb();
  const other = newToken();
  const [user] = await db.insert(users).values({ name: "Pembaca", email: "reader-delete@example.com" }).returning();
  await db.insert(sessions).values({ id: digest(other), userId: user.id, expiresAt: new Date(Date.now() + 3600_000) });
  const all = { action: "delete_all", confirmation: "HAPUS", count: await db.$count(comments) };
  for (const payload of [all, { action: "delete", ids: [randomUUID()] }]) {
    expect((await patch("", payload)).status).toBe(401);
    expect((await patch(other, payload)).status).toBe(403);
  }
  expect((await patch(token, { ...all, confirmation: "hapus" })).status).toBe(400);
  expect((await patch(token, { ...all, count: all.count + 1 })).status).toBe(409);
  expect((await patch(token, all)).status).toBe(200);
  expect(await db.$count(comments)).toBe(0);
});

it("memfilter rentang notifikasi dan mengurutkan sebelum pagination", async () => {
  const now = Date.UTC(2026, 0, 30);
  const day = 86_400_000;
  const q = "Fixture rentang";
  const [newest, boundary, older] = await getDb().insert(dashboardNotifications).values([
    { title: q, kind: "security", createdAt: new Date(now - day) },
    { title: q, kind: "security", createdAt: new Date(now - 7 * day) },
    { title: q, kind: "security", createdAt: new Date(now - 7 * day - 1) },
    ...Array.from({ length: PAGE_SIZE - 1 }, () => ({
      title: q, kind: "security" as const, createdAt: new Date(now - 2 * day),
    })),
  ]).returning({ id: dashboardNotifications.id });
  const actor = { ...await requireSession(token), isSuperAdmin: true };
  const filters = { unread: "false", type: "security", q, days: "7" } as const;
  const oldestPage = await readNotifications(actor, { ...filters, sort: "oldest" }, true, now);
  const nextPage = await readNotifications(actor, { ...filters, sort: "oldest", page: "2" }, true, now);
  const newestPage = await readNotifications(actor, filters, true, now);
  const widerRange = await readNotifications(actor, { ...filters, days: "14", sort: "oldest" }, true, now);
  expect(oldestPage.total).toBe(PAGE_SIZE + 1);
  expect(oldestPage.items).toHaveLength(PAGE_SIZE);
  expect(oldestPage.items[0].id).toBe(String(boundary.id));
  expect(nextPage.items.map(item => item.id)).toEqual([String(newest.id)]);
  expect(newestPage.items[0].id).toBe(String(newest.id));
  expect(widerRange.total).toBe(PAGE_SIZE + 2);
  expect(widerRange.items[0].id).toBe(String(older.id));
});


it("membatasi Statistik dan CSV menurut izin serta mengecualikan draf dan arsip dari produktivitas", async () => {
  const db = getDb();
  const own = await requireSession(token);
  const [reviewer] = await db.insert(users).values({ name: "Reviewer", email: "stats-reviewer@example.test" }).returning();
  const reviewerToken = newToken();
  await db.insert(sessions).values({ id: digest(reviewerToken), userId: reviewer.id, expiresAt: new Date(Date.now() + 3600_000) });
  await db.insert(userPermissions).values({ userId: reviewer.id, permission: "post:read" });
  const publishedAt = new Date("2020-12-29T04:00:00Z");
  const [mine, other] = await db.insert(posts).values([
    { permalink: "stats-own", status: "published", authorId: own.id },
    { permalink: "stats-other", status: "published", authorId: reviewer.id },
    { permalink: "stats-draft", status: "draft", authorId: own.id },
    { permalink: "stats-archive", status: "archived", authorId: own.id },
  ].map(row => ({ ...row, title: row.permalink, createdAt: publishedAt, publishedAt,
    contentJson: { type: "doc" }, contentHtml: "<p>Statistik</p>" }))).returning();
  await db.insert(articleVisits).values([
    { postId: mine.id, day: "2020-12-29", reader: "fixture-reader", views: 2 },
    { postId: mine.id, day: "2020-12-30", reader: "fixture-reader", views: 3 },
    { postId: other.id, day: "2020-12-30", reader: "fixture-reader", views: 4 },
  ]);

  const filter = { year: "2020", month: "12" };
  const ownStats = await publicationStats(own, filter);
  expect(ownStats.activity).toEqual([{ day: "2020-12-29", count: 1 }]);
  expect(ownStats).toMatchObject({ views: 5, readers: 1 });
  expect(ownStats.rows.map(row => row.permalink).sort()).toEqual(["stats-archive", "stats-draft", "stats-own"]);
  const reviewerActor = await requireSession(reviewerToken);
  const fullStats = await publicationStats(reviewerActor, filter);
  expect(fullStats.activity).toEqual([{ day: "2020-12-29", count: 2 }]);
  expect(fullStats).toMatchObject({ views: 9, readers: 1 });
  const withoutHourlyHistory = await publicationStats(reviewerActor, { ...filter, bucket: "2020-12-29" });
  expect(withoutHourlyHistory.hourlyViews).toEqual([]);
  expect(withoutHourlyHistory.views).toBe(9);

  const range = { from: "2020-12-29", to: "2020-12-30", status: "published" } as const;
  const report = await publicationReport(own, range, "2020-12-30");
  const detail = await publicationDetail(own, range, 10, 0);
  const response = await exportStats(new Request(
    "https://blog.test/api/admin/stats/export?range=custom&from=2020-12-29&to=2020-12-30&status=published",
    { headers: { Cookie: "__Host-riko-session=" + token } },
  ), undefined);
  expect(report.current).toEqual({ views: 5, readers: 1, published: 1 });
  expect(report.trend.reduce((sum, row) => sum + row.views, 0)).toBe(report.current.views);
  expect(report.popular?.[0].count).toBe(report.current.views);
  expect(report.shares?.[0].count).toBe(report.current.views);
  expect(detail.rows[0].views).toBe(report.current.views);
  expect(await response.text()).toContain('"stats-own","stats-own","2020-12-29","11:00","","published","5","1"');

  await db.update(posts).set({ categoryId }).where(eq(posts.id, mine.id));
  await db.insert(articleHourlyViews).values({ postId: mine.id, day: "2020-12-29", hour: 11, views: 2 });
  const weeklyFilter = { from: "2020-12-01", to: "2021-01-03", category: categoryId };
  const weekly = await publicationReport(reviewerActor, weeklyFilter, "2021-01-03");
  expect(weekly.resolution).toBe("week");
  expect(weekly.current).toEqual({ views: 5, readers: 1, published: 1 });
  expect(weekly.trend.find(row => row.views)).toMatchObject({ from: "2020-12-29", views: 5, readers: 1, published: 1 });
  expect(weekly.hourly).toEqual({ since: "2020-12-29", rows: [{ weekday: 2, hour: 11, count: 2 }] });
  expect((await publicationDetail(reviewerActor, { ...weeklyFilter, hour: "2-11" }, 10, 0)).rows.map(row => row.id)).toEqual([mine.id]);
  expect((await publicationDetail(reviewerActor, { ...weeklyFilter, hour: "2-12" }, 10, 0)).rows).toEqual([]);
  const monthly = await publicationReport(reviewerActor, { ...weeklyFilter, from: "2020-07-01", to: "2021-01-31" }, "2021-01-31");
  expect(monthly.resolution).toBe("month");
  expect(monthly.trend.find(row => row.views)).toMatchObject({ from: "2020-12-01", views: 5, readers: 1, published: 1 });



  const download = (session?: string) => exportStats(new Request(
    "https://blog.test/api/admin/stats/export?year=2020&month=12",
    { headers: session ? { Cookie: "__Host-riko-session=" + session } : {} },
  ), undefined);
  expect((await download()).status).toBe(401);
  const ownCsv = await (await download(token)).text();
  expect(ownCsv).toContain("stats-own");
  expect(ownCsv).not.toContain("stats-other");
  expect(await (await download(reviewerToken)).text()).toContain("stats-other");
});
