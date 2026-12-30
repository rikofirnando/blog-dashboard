import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import { and, eq, sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { generate } from "otplib";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { POST as submitRegistration } from "../../src/app/api/auth/register/route";
import { POST as reviewRegistration } from "../../src/app/api/admin/users/registration/route";
import { GET as otpStatus, POST as otp } from "../../src/app/api/auth/otp/route";
import { POST as directFactor } from "../../src/app/api/auth/authenticator/route";
import { GET as listUsers, POST as inviteUser } from "../../src/app/api/admin/users/route";
import { GET as getUser, PATCH as patchUser } from "../../src/app/api/admin/users/[id]/route";
import { PATCH as patchPost, DELETE as deletePost } from "../../src/app/api/admin/posts/[id]/route";
import { POST as verifyTotp } from "../../src/app/api/auth/2fa/verify/route";
import { POST as acceptInvite } from "../../src/app/api/auth/invite/route";
import { POST as login } from "../../src/app/api/auth/login/route";
import { POST as logout } from "../../src/app/api/auth/logout/route";
import { POST as resetPassword } from "../../src/app/api/auth/reset-password/route";
import { GET as getProfile, PATCH as patchProfile } from "../../src/app/api/auth/profile/route";
import { getDb, getPool } from "../../src/db/client";
import { GET as publishedDownloads } from "../../src/app/api/downloads/route";
import { GET as publishedInterviews } from "../../src/app/api/interviews/route";
import { downloadItems, interviewQuestions, auditLogs, authRateLimits, authTokens, categories, importJobs, media, otpChallenges, postRevisions, posts, publicSubmissions, registrationInvites, registrationRequests, series, sessions, siteSettings, tags, userPermissions, users } from "../../src/db/schema";
import type { Permission } from "../../src/lib/permissions";
import { digest, hashPassword, newToken, openTotp, sealTotp } from "../../src/server/auth/crypto";
import { details } from "../../src/server/auth/http";
import { bootstrapAdmin } from "../../src/server/services/bootstrap-admin";
import { stopJobClient } from "../../src/worker/queues";
import { startOtp } from "../../src/server/services/otp";
import { limitKey } from "../../src/server/services/rate-limit";

vi.mock("next/server", async (importOriginal) => ({
  ...await importOriginal<typeof import("next/server")>(),
  after: (callback: () => Promise<void>) => { void callback(); },
}));

const base = "https://blog.test";
const fixturePassword = "A passphrase for tests";
const cookiePrefix = "__Host-riko-session=";
let container: StartedPostgreSqlContainer | undefined;
let passwordHash: string;
let superId: string;
let superCookie: string;
let serial = 0;
let storage: string;

function challengeFor(request: Request, answer = "426751") {
  return { answer, ticket: sealTotp(JSON.stringify({ answer: "426751", issued: Date.now() - 4000, nonce: newToken() }),
    "auth-captcha:" + details(request).ipHash) };
}

function req(path: string, method = "GET", cookie?: string, body?: unknown, origin = base) {
  if (path === "/login" && body && typeof body === "object") {
    body = { ...body, captcha: challengeFor(new Request(base)) };
  }
  return new Request(new URL(path, base), {
    method,
    headers: {
      Origin: origin, "Content-Type": "application/json", "User-Agent": "Phase 2 test",
      ...(cookie ? { Cookie: cookie } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

function context(id: string) {
  return { params: Promise.resolve({ id }) };
}

function sessionFrom(response: Response) {
  return response.headers.get("Set-Cookie")?.split(";")[0];
}

async function fixture(grants: Permission[] = []) {
  const email = `fixture${++serial}@example.com`;
  const [user] = await getDb().insert(users).values({ email, name: email, passwordHash }).returning();
  if (grants.length) await getDb().insert(userPermissions).values(grants.map((permission) => ({ userId: user.id, permission })));
  const token = newToken();
  await getDb().insert(sessions).values({ id: digest(token), userId: user.id, expiresAt: sql`now() + interval '7 days'` });
  return { ...user, cookie: cookiePrefix + token };
}

async function article(authorId: string) {
  const [post] = await getDb().insert(posts).values({
    authorId, title: "RBAC fixture", permalink: `test-${++serial}`, contentJson: { type: "doc", content: [{ type: "paragraph" }] }, contentHtml: "",
  }).returning();
  return post;
}

async function setPassword(handler: typeof acceptInvite, token: string, password = fixturePassword) {
  return handler(req("/redeem", "POST", undefined, { token, password }), undefined);
}

beforeAll(async () => {
  const external = process.env.AUTH_TEST_DATABASE_URL;
  if (!external) container = await new PostgreSqlContainer("postgres:16-alpine").start();
  vi.stubEnv("DATABASE_URL", external ?? container!.getConnectionUri());
  vi.stubEnv("APP_URL", base);
  vi.stubEnv("AUTH_SECRET", "a".repeat(64));
  vi.stubEnv("ENCRYPTION_KEY", "12".repeat(32));
  vi.stubEnv("SMTP_URL", "");
  vi.stubEnv("SMTP_FROM", "");
  vi.stubEnv("AUTH_TRUST_CLOUDFLARE", "false");
  storage = await mkdtemp(join(tmpdir(), "blog-matrix-"));
  vi.stubEnv("UPLOADS_DIR", storage);
  await migrate(getDb(), { migrationsFolder: "./drizzle" });
  passwordHash = await hashPassword(fixturePassword);

  const original = (await bootstrapAdmin(getDb(), "super@example.com"))!;
  expect(await bootstrapAdmin(getDb(), "super@example.com")).toBeUndefined();
  await getDb().update(authTokens).set({ expiresAt: sql`now() - interval '1 second'` })
    .where(eq(authTokens.tokenHash, digest(original)));
  const token = await bootstrapAdmin(getDb(), "super@example.com");
  expect(token).toBeTruthy();
  expect(token).not.toBe(original);
  expect((await setPassword(acceptInvite, original)).status).toBe(400);
  expect((await setPassword(acceptInvite, token!)).status).toBe(200);
  const [admin] = await getDb().select().from(users).where(eq(users.email, "super@example.com"));
  superId = admin.id;
  const challenge = await login(req("/login", "POST", undefined, { email: admin.email, password: fixturePassword }), undefined);
  expect(challenge.headers.get("Set-Cookie")).toBeNull();
  expect(challenge.status).toBe(200);
  const data = await challenge.json();
  expect(data.stage).toBe("enroll");
  const response = await verifyTotp(req("/verify", "POST", undefined, {
    challenge: data.challenge, code: await generate({ secret: data.secret }),
  }), undefined);
  expect(response.status).toBe(200);
  expect(response.headers.get("Set-Cookie")).toMatch(/Path=\/; HttpOnly; Secure; SameSite=Lax/);
  superCookie = sessionFrom(response)!;
}, 120_000);

afterAll(async () => {
  if (container || process.env.AUTH_TEST_DATABASE_URL) {
    try {
      await stopJobClient();
      await getPool().end();
    } finally {
      await container?.stop();
    }
  }
  if (storage) await rm(storage, { recursive: true, force: true });
  vi.unstubAllEnvs();
}, 30_000);

describe("RBAC", () => {
  it("AC-R1 menolak DELETE dan baris tetap utuh", async () => {
    const user = await fixture(["post:update:any"]);
    const post = await article(user.id);
    const response = await deletePost(req("/posts/" + post.id, "DELETE", user.cookie), context(post.id));
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: "FORBIDDEN", required: "post:delete" });
    expect((await getDb().select().from(posts).where(eq(posts.id, post.id)))[0]).toEqual(post);
  });

  it("AC-R2 membedakan post:update:own dan post:update:any", async () => {
    const [owner, other, editor] = await Promise.all([
      fixture(["post:update:own"]), fixture(["post:update:own"]), fixture(["post:update:any"]),
    ]);
    const post = await article(owner.id);
    const attempt = (cookie: string) => patchPost(req("/posts/" + post.id, "PATCH", cookie, { version: 1 }), context(post.id));
    const denied = await attempt(other.cookie);
    expect(denied.status).toBe(403);
    expect(await denied.json()).toEqual({ error: "FORBIDDEN", required: "post:update:any" });
    expect((await attempt(owner.cookie)).status).toBe(200);
    expect((await attempt(editor.cookie)).status).toBe(409);
  });

  it("AC-R3 menonaktifkan user dan mencabut cookie lama pada request berikutnya", async () => {
    const target = await fixture(["user:manage"]);
    const before = await listUsers(req("/users", "GET", target.cookie), undefined);
    expect(before.status).toBe(200);
    const result = await patchUser(req("/users/" + target.id, "PATCH", superCookie, { action: "update", active: false }), context(target.id));
    expect(result.status).toBe(200);
    const after = await listUsers(req("/users", "GET", target.cookie), undefined);
    expect(after.status).toBe(401);
    expect(await getDb().select().from(sessions).where(eq(sessions.userId, target.id))).toHaveLength(0);
  });

  it("AC-R4 tidak menghitung Super Admin yang masih menunggu aktivasi", async () => {
    const email = "pending-super@example.com";
    const invited = await inviteUser(req("/users", "POST", superCookie, {
      name: "Pending Super Admin", email, permissions: [], superAdmin: true,
    }), undefined);
    expect(invited.status).toBe(201);
    for (const update of [{ active: false }, { superAdmin: false }]) {
      const result = await patchUser(req("/users/" + superId, "PATCH", superCookie, { action: "update", ...update }), context(superId));
      expect(result.status).toBe(409);
      expect(await result.json()).toMatchObject({ error: "LAST_SUPER_ADMIN" });
    }
    const [admin] = await getDb().select().from(users).where(eq(users.id, superId));
    expect(admin).toMatchObject({ isActive: true, isSuperAdmin: true, totpEnabled: true });
    const [pending] = await getDb().select({ id: users.id }).from(users).where(eq(users.email, email));
    expect((await patchUser(req("/users/" + pending.id, "PATCH", superCookie, {
      action: "update", superAdmin: false,
    }), context(pending.id))).status).toBe(200);
  });

  it("menolak mutasi akun sendiri dan perubahan Super Admin oleh pengelola delegasi", async () => {
    const manager = await fixture(["user:manage", "post:read"]);
    const target = await fixture();
    const patch = (id: string, cookie: string, body: object) =>
      patchUser(req("/users/" + id, "PATCH", cookie, body), context(id));
    expect((await patch(superId, superCookie, { action: "delete-account" })).status).toBe(409);
    expect((await patch(manager.id, manager.cookie, { action: "update", active: false })).status).toBe(409);
    expect((await patch(manager.id, manager.cookie, { action: "update", permissions: ["user:manage"] })).status).toBe(409);
    expect((await patch(target.id, manager.cookie, { action: "update", superAdmin: true })).status).toBe(403);
    expect((await patch(superId, manager.cookie, { action: "update", superAdmin: false })).status).toBe(403);
    expect((await patch(superId, manager.cookie, { action: "delete-account" })).status).toBe(403);
    for (const fields of [{ superAdmin: true }, { permissions: ["post:delete"] }]) {
      const result = await inviteUser(req("/users", "POST", manager.cookie, {
        name: "Delegated invitation", email: "delegated-forbidden@example.com", permissions: [], ...fields,
      }), undefined);
      expect(result.status).toBe(403);
    }
    expect(await getDb().$count(users, eq(users.email, "delegated-forbidden@example.com"))).toBe(0);
  });

  it("menerapkan izin terbaru pada cookie yang sama setelah mutasi lewat API", async () => {
    const target = await fixture(["user:manage"]);
    expect((await listUsers(req("/users", "GET", target.cookie), undefined)).status).toBe(200);
    const path = "/users/" + target.id;
    expect((await patchUser(req(path, "PATCH", superCookie, {
      action: "update", permissions: ["post:read"],
    }), context(target.id))).status).toBe(200);
    expect((await listUsers(req("/users", "GET", target.cookie), undefined)).status).toBe(403);
    expect((await getProfile(req("/profile", "GET", target.cookie), undefined)).status).toBe(200);
  });

  it("mencatat perubahan peran, status, 2FA dan sesi tanpa kredensial", async () => {
    const target = await fixture();
    const path = "/users/" + target.id;
    for (const body of [
      { action: "update", permissions: ["post:read"], superAdmin: true },
      { action: "update", superAdmin: false, active: false },
      { action: "update", active: true },
      { action: "reset-2fa" },
      { action: "reset-sessions" },
    ]) {
      expect((await patchUser(req(path, "PATCH", superCookie, body), context(target.id))).status).toBe(200);
    }
    const response = await getUser(req(path, "GET", superCookie), context(target.id));
    const { activity } = await response.json();
    expect(activity.map(({ action }: { action: string }) => action)).toEqual(expect.arrayContaining([
      "user.permissions_changed", "user.role_changed", "user.suspended", "user.activated", "user.totp_reset", "user.reset-sessions",
    ]));
    expect(JSON.stringify(activity)).not.toContain(fixturePassword);
    expect(JSON.stringify(activity)).not.toContain(target.cookie.slice(cookiePrefix.length));
  });

  it("membaca izin terbaru dan mencegah eskalasi manajer delegasi", async () => {
    const manager = await fixture(["user:manage", "post:read"]);
    const target = await fixture();
    const attempt = (permissions: Permission[]) => patchUser(
      req("/users/" + target.id, "PATCH", manager.cookie, { action: "update", permissions }), context(target.id),
    );
    expect((await attempt(["user:manage"])).status).toBe(403);
    expect((await attempt(["post:delete"])).status).toBe(403);
    expect((await attempt(["post:read"])).status).toBe(200);
    const resetSuper = await patchUser(req("/users/" + superId, "PATCH", manager.cookie, { action: "reset-2fa" }), context(superId));
    expect(resetSuper.status).toBe(403);
    await getDb().delete(userPermissions).where(and(eq(userPermissions.userId, manager.id), eq(userPermissions.permission, "user:manage")));
    expect((await listUsers(req("/users", "GET", manager.cookie), undefined)).status).toBe(403);
  });
});

const adminRoutes = import.meta.glob("../../src/app/api/admin/**/route.{ts,tsx,js,jsx}", { eager: true });
type Handler = (request: Request, context: { params: Promise<Record<string, unknown>> }) => Promise<Response>;
const methods = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"];

type MatrixCase = { route: string; method: string; permission?: Permission; superAdmin?: boolean; success: number; body?: unknown };
const resources = {
  downloads:{category:"Tools",slug:"tool",title:"Tool",summary:"Sample",githubUrl:"https://github.com/rikofirnando"},
  interviews:{category:"QA",slug:"qa",question:"What?",level:"junior" as const,shortAnswer:"Short",fullAnswer:"**Markdown**"},
};
const matrix: MatrixCase[] = [
  {route:"resource-preview",method:"POST",permission:"taxonomy:manage",success:200,body:{source:"**Safe**"}},
  ...Object.entries(resources).flatMap(([route,body]):MatrixCase[]=>[
    {route,method:"GET",permission:"taxonomy:manage",success:200},
    {route,method:"POST",permission:"taxonomy:manage",success:201,body},
    {route:route+"/[id]",method:"GET",permission:"taxonomy:manage",success:200},
    {route:route+"/[id]",method:"PATCH",permission:"taxonomy:manage",success:200,body:{status:"published"}},
    {route:route+"/[id]",method:"DELETE",permission:"taxonomy:manage",success:204},
  ]),
  { route: "stats/export", method: "GET", success: 200 },
  { route: "settings/otp", method: "PATCH", superAdmin: true, success: 200, body: { channel: "sandbox", enabled: false } },
  { route: "settings/otp", method: "POST", superAdmin: true, success: 200, body: { action: "verify-telegram" } },
  { route: "submissions", method: "PATCH", permission: "feedback:manage", success: 200 },
  { route: "notifications", method: "GET", success: 200 },
  { route: "notifications", method: "PATCH", success: 200, body: { all: true } },
  { route: "scheduler", method: "POST", permission: "settings:manage", success: 200,
    body: { action: "save", rule: { name: "Matrix scheduler", target: "publish", active: false, days: [], hour: 12, minute: 0, platforms: [], format: "post" } } },
  { route: "scheduler/social", method: "POST", permission: "post:publish", success: 404,
    body: { postId: "25099dce-e8fe-4d20-b866-52d29892f897", platforms: ["x"], format: "post" } },
  { route: "comments", method: "GET", permission: "comment:moderate", success: 200 },
  { route: "comments", method: "PATCH", permission: "comment:moderate", success: 200,
    body: { action: "settings", autoApprove: true, words: [], domains: [] } },
  { route: "users/registration", method: "GET", superAdmin: true, success: 200 },
  { route: "users/registration", method: "POST", superAdmin: true, success: 200, body: { action: "invite", email: "private@example.com" } },
  { route: "users", method: "GET", permission: "user:manage", success: 200 },
  { route: "users", method: "POST", permission: "user:manage", success: 201,
    body: { email: "matrix@example.com", name: "Matrix", permissions: [] } },
  { route: "users/[id]", method: "GET", permission: "user:manage", success: 200 },
  { route: "users/[id]", method: "PATCH", permission: "user:manage", success: 200, body: { action: "update", name: "Matrix" } },
  { route: "posts", method: "GET", success: 200 },
  { route: "posts", method: "POST", permission: "post:create", success: 201, body: { title: "Matrix creation" } },
  { route: "posts/schedule", method: "POST", permission: "post:publish", success: 200 },
  { route: "export", method: "POST", success: 200 },
  { route: "posts/[id]", method: "GET", permission: "post:read", success: 200 },
  { route: "posts/[id]", method: "PATCH", permission: "post:update:any", success: 200, body: { version: 1 } },
  { route: "posts/[id]", method: "DELETE", permission: "post:delete", success: 204 },
  ...["publish", "schedule", "unpublish", "archive"].map((action): MatrixCase => ({
    route: "posts/[id]/" + action, method: "POST", permission: "post:publish", success: 200,
    body: { version: 1, ...(action === "schedule" ? { publishedAt: new Date(Date.now() + 3_600_000).toISOString() } : {}) },
  })),
  { route: "posts/[id]/restore", method: "POST", permission: "post:delete", success: 200 },
  { route: "posts/[id]/revisions", method: "GET", permission: "post:update:any", success: 200 },
  { route: "posts/[id]/revisions/[revisionId]/restore", method: "POST", permission: "post:update:any", success: 200,
    body: { version: 1 } },
  { route: "taxonomy/preset", method: "POST", permission: "taxonomy:manage", success: 200, body: { preset: "it" } },
  ...["categories", "tags", "series"].flatMap((route): MatrixCase[] => [
    { route, method: "GET", success: 200 },
    { route, method: "POST", permission: "taxonomy:manage", success: 201, body: { name: "New " + route, title: "New series" } },
    { route: route + "/[id]", method: "GET", success: 200 },
    { route: route + "/[id]", method: "PATCH", permission: "taxonomy:manage", success: 200, body: { name: "Updated", title: "Updated" } },
    { route: route + "/[id]", method: "DELETE", permission: "taxonomy:manage", success: 204 },
  ]),
  { route: "media", method: "GET", success: 200 },
  { route: "media", method: "PATCH", permission: "media:delete", success: 200 },
  { route: "media", method: "POST", permission: "media:upload", success: 202 },
  { route: "media/[id]", method: "GET", success: 200 },
  { route: "media/[id]", method: "PATCH", permission: "media:upload", success: 200, body: { altText: "Updated" } },
  { route: "media/[id]", method: "DELETE", permission: "media:delete", success: 204 },
  ...["OPTIONS", "POST", "HEAD", "PATCH", "DELETE"].map((method): MatrixCase => ({
    route: "uploads/[[...upload]]", method, permission: "media:upload",
    success: { OPTIONS: 204, POST: 201, HEAD: 200, PATCH: 204, DELETE: 204 }[method]!,
  })),
  { route: "ads", method: "GET", permission: "settings:manage", success: 200 },
  { route: "ads", method: "PATCH", permission: "settings:manage", success: 200, body: {
    action: "settings", preferences: { enabled: true, slots: { top: true, middle: false, bottom: false, right: true }, interval: 5, closeClicks: 5 },
  } },
  { route: "import/history", method: "PATCH", permission: "notion:import", success: 200 },
  { route: "import/notion", method: "GET", permission: "notion:import", success: 200 },
  { route: "import/notion", method: "POST", permission: "notion:import", success: 202 },
  { route: "import/markdown", method: "POST", permission: "notion:import", success: 201,
    body: { batchId: "25099dce-e8fe-4d20-b866-52d29892f897", files: [{ name: "matrix.md", source: "# Matrix\n\nIsi Markdown." }] } },
  { route: "import/notion/[id]", method: "GET", permission: "notion:import", success: 200 },
  ...["OPTIONS", "POST", "HEAD", "PATCH", "DELETE"].map((method): MatrixCase => ({
    route: "import/notion/uploads/[[...upload]]", method, permission: "notion:import",
    success: { OPTIONS: 204, POST: 201, HEAD: 200, PATCH: 204, DELETE: 204 }[method]!,
  })),
];

function getHandler(route: string, method: string) {
  return (adminRoutes[`../../src/app/api/admin/${route}/route.ts`] as Record<string, Handler>)[method];
}

function tusRequest(method: string, cookie?: string, key?: string, prefix = "/api/admin/uploads", data = Uint8Array.of(1), size = 10) {
  const request = req(prefix + (key ? "/" + key : ""), method, cookie);
  request.headers.set("Tus-Resumable", "1.0.0");
  if (method === "POST") request.headers.set("Upload-Length", String(size));
  if (method !== "PATCH") return request;
  request.headers.set("Content-Type", "application/offset+octet-stream");
  request.headers.set("Upload-Offset", "0");
  return new Request(request.url, { method, headers: request.headers, body: new Uint8Array(data) });
}

describe("AC-R5 matriks permission", () => {
  it("mewajibkan setiap metode yang diekspor rute admin terdaftar", () => {
    const actual = Object.entries(adminRoutes).flatMap(([path, route]) => methods
      .filter((method) => method in (route as object))
      .map((method) => method + " " + path.split("/api/admin/")[1].replace(/\/route\.(?:tsx?|jsx?)$/, "")));
    expect(actual.sort()).toEqual(matrix.map(({ route, method }) => method + " " + route).sort());
  });

  it.each(matrix)("$method $route memeriksa sesi dan permission", async ({ route, method, permission, superAdmin, success, body }) => {
    const subject = await fixture();
    const denied = await fixture();
    const permitted = await fixture(permission ? [permission] : []);
    const db = getDb();
    const handler = getHandler(route, method);
    let id = subject.id;
    let revisionId: string | undefined;
    let upload: string[] | undefined;
    if (route.startsWith("posts/")) {
      const post = await article(subject.id);
      id = post.id;
      const [category] = await db.insert(categories).values({ name: "Category", slug: "cat-" + ++serial }).returning();
      await db.update(posts).set({ categoryId: category.id, ...(route === "posts/[id]/restore" ? { deletedAt: new Date() } : {}) })
        .where(eq(posts.id, id));
      const [snapshot] = await db.insert(postRevisions).values({
        postId: id, title: post.title, contentJson: post.contentJson, version: post.version,
      }).returning();
      revisionId = snapshot.id;
    }
    if (route === "submissions") {
      const [entry] = await db.insert(publicSubmissions).values({
        kind: "feedback", category: "Fitur Blog", name: "Pembaca", email: "feedback@example.test", body: "Masukan untuk tulisan.",
      }).returning();
      body = { action: "status", id: entry.id, status: "archived" };
    }
    if (route === "posts/schedule" || route === "export") {
      const post = await article(permitted.id);
      body = route === "export" ? { scope: "selected", ids: [post.id], format: "md" } : {
        entries: [{ id: post.id, version: post.version, date: "2099-01-01", time: "09:00" }],
      };
    }
    if(route==="downloads/[id]") [{id}]=await db.insert(downloadItems).values({...resources.downloads,slug:"tool-"+ ++serial}).returning();
    if(route==="interviews/[id]") [{id}]=await db.insert(interviewQuestions).values({...resources.interviews,slug:"qa-"+ ++serial}).returning();
    if (route === "categories/[id]") {
      [{ id }] = await db.insert(categories).values({ name: "Category", slug: "cat-" + ++serial })
        .returning({ id: categories.id });
    }
    if (route === "tags/[id]") {
      [{ id }] = await db.insert(tags).values({ name: "Tag", slug: "tag-" + ++serial }).returning({ id: tags.id });
    }
    if (route === "series/[id]") {
      [{ id }] = await db.insert(series).values({ title: "Series", slug: "series-" + ++serial })
        .returning({ id: series.id });
    }
    if (route === "media/[id]" || (route === "media" && method === "PATCH")) {
      [{ id }] = await db.insert(media).values({
        uploaderId: permitted.id, kind: "image", mimeType: "image/webp", storagePath: "fixture", sizeBytes: 10n,
      }).returning({ id: media.id });
    }
    if (route === "media" && method === "PATCH") body = { ids: [id], action: "trash" };
    const tus = route.endsWith("/[[...upload]]");
    const uploadPrefix = tus ? "/api/admin/" + route.replace("/[[...upload]]", "") : undefined;
    if (route === "import/history") {
      const [job] = await db.insert(importJobs).values({ userId: permitted.id, sourceFile: "", source: "markdown", status: "completed" })
        .returning({ id: importJobs.id });
      body = { id: job.id };
    }
    if (route === "import/notion/[id]") {
      [{ id }] = await db.insert(importJobs).values({ userId: permitted.id, sourceFile: "[]" }).returning({ id: importJobs.id });
    }
    if (route === "import/notion" && method === "POST") {
      const archive = new Uint8Array(await readFile("tests/fixtures/notion-export-sample.zip"));
      const route = "import/notion/uploads/[[...upload]]";
      const prefix = "/api/admin/import/notion/uploads";
      const created = await getHandler(route, "POST")(tusRequest("POST", permitted.cookie, undefined, prefix, archive, archive.length),
        { params: Promise.resolve({}) });
      const key = created.headers.get("Location")!.split("/").at(-1)!;
      const patched = await getHandler(route, "PATCH")(tusRequest("PATCH", permitted.cookie, key, prefix, archive),
        { params: Promise.resolve({ upload: [key] }) });
      expect(patched.status).toBe(204);
      body = { uploads: [key] };
    }
    if (tus && ["HEAD", "PATCH", "DELETE"].includes(method)) {
      const created = await getHandler(route, "POST")(tusRequest("POST", permitted.cookie, undefined, uploadPrefix), { params: Promise.resolve({}) });
      expect(created.status).toBe(201);
      upload = [created.headers.get("Location")!.split("/").at(-1)!];
    }
    const path = "/api/admin/" + route.replace("[id]", id).replace("[revisionId]", revisionId ?? "");
    const send = (cookie?: string) => {
      let request: Request;
      if (tus) request = tusRequest(method, cookie, upload?.[0], uploadPrefix);
      else if (route === "media" && method === "POST") {
        const file = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jChsAAAAASUVORK5CYII=", "base64");
        const headers = req(path, "GET", cookie).headers;
        headers.set("Content-Type", "image/png");
        request = new Request(new URL(path, base), { method, headers, body: new Uint8Array(file) });
      } else request = req(path, method, cookie, body);
      return handler(request, { params: Promise.resolve({ id, revisionId, upload }) });
    };
    expect((await send()).status).toBe(401);
    if (permission) {
      const response = await send(denied.cookie);
      expect(response.status).toBe(403);
      expect(await response.json()).toEqual({ error: "FORBIDDEN", required: permission });
    }
    if (superAdmin) expect((await send(permitted.cookie)).status).toBe(403);
    expect((await send(superAdmin ? superCookie : permitted.cookie)).status).toBe(success);
  });
});

describe("Sesi, undangan, dan kata sandi", () => {
  it("menolak Origin berbeda dan merotasi cookie setelah login", async () => {
    const user = await fixture();
    const body = { email: user.email.toUpperCase(), password: fixturePassword };
    expect((await login(req("/login", "POST", user.cookie, body, "https://wrong.test"), undefined)).status).toBe(403);
    const response = await login(req("/login", "POST", user.cookie, body), undefined);
    expect(response.status).toBe(200);
    const next = sessionFrom(response);
    expect(next).toBeTruthy();
    expect(next).not.toBe(user.cookie);
    expect((await getProfile(req("/profile", "GET", user.cookie), undefined)).status).toBe(401);
    expect((await getProfile(req("/profile", "GET", next), undefined)).status).toBe(200);
    expect((await logout(req("/logout", "POST", next), undefined)).headers.get("Set-Cookie")).toContain("Max-Age=0");
    expect((await getProfile(req("/profile", "GET", next), undefined)).status).toBe(401);
  });

  it("memperpanjang idle, menolak idle habis dan batas absolut", async () => {
    const user = await fixture();
    const hash = digest(user.cookie.slice(cookiePrefix.length));
    await getDb().update(sessions).set({ expiresAt: sql`now() + interval '1 minute'` }).where(eq(sessions.id, hash));
    expect((await getProfile(req("/profile", "GET", user.cookie), undefined)).status).toBe(200);
    const [current] = await getDb().select().from(sessions).where(eq(sessions.id, hash));
    expect(+current.expiresAt - Date.now()).toBeGreaterThan(6 * 86_400_000);
    await getDb().update(sessions).set({ expiresAt: sql`now() - interval '1 second'` }).where(eq(sessions.id, hash));
    expect((await getProfile(req("/profile", "GET", user.cookie), undefined)).status).toBe(401);
    await getDb().update(sessions).set({ createdAt: sql`now() - interval '30 days'`, expiresAt: sql`now() + interval '1 minute'` }).where(eq(sessions.id, hash));
    expect((await getProfile(req("/profile", "GET", user.cookie), undefined)).status).toBe(401);
  });

  it("mengizinkan satu klaim undangan, mereset kata sandi dan mencabut sesi", async () => {
    const email = "invite-flow@example.com";
    const result = await inviteUser(req("/users", "POST", superCookie, { name: "Invitation", email, permissions: ["post:read"] }), undefined);
    expect(result.status).toBe(201);
    const { link } = await result.json();
    const token = new URL(link).searchParams.get("token")!;
    const [stored] = await getDb().select().from(authTokens).where(eq(authTokens.tokenHash, digest(token)));
    expect(+stored.expiresAt - Date.now()).toBeGreaterThan(71 * 60 * 60_000);
    const responses = await Promise.all([setPassword(acceptInvite, token), setPassword(acceptInvite, token)]);
    expect(responses.map((response) => response.status).sort()).toEqual([200, 400]);
    const [user] = await getDb().select().from(users).where(eq(users.email, email));
    expect(user.passwordHash).toMatch(/^\$argon2id\$/);
    const logged = await login(req("/login", "POST", undefined, { email, password: fixturePassword }), undefined);
    const cookie = sessionFrom(logged);
    expect(cookie).toBeTruthy();
    const reset = await patchUser(req("/users/" + user.id, "PATCH", superCookie, { action: "reset-password" }), context(user.id));
    expect(reset.status).toBe(200);
    expect((await getProfile(req("/profile", "GET", cookie), undefined)).status).toBe(401);
    const resetToken = new URL((await reset.json()).link).searchParams.get("token")!;
    expect((await setPassword(resetPassword, resetToken, "New password only for test")).status).toBe(200);
    expect((await setPassword(resetPassword, resetToken)).status).toBe(400);
    const audit = await getDb().select({ action: auditLogs.action, metadata: auditLogs.metadata })
      .from(auditLogs).where(eq(auditLogs.targetId, user.id));
    expect(audit.map(({ action }) => action)).toEqual(expect.arrayContaining(["user.invited", "auth.invite_accepted", "auth.password_reset"]));
    expect(JSON.stringify(audit)).not.toContain(resetToken);
    expect(JSON.stringify(audit)).not.toContain(token);
    expect(JSON.stringify(audit)).not.toContain(fixturePassword);
  });

  it("mengganti dan membatalkan tautan aktivasi tanpa menghapus akun", async () => {
    const email = "cancel-activation@example.com";
    const initial = await inviteUser(req("/users", "POST", superCookie, {
      name: "Cancelled activation", email, permissions: [],
    }), undefined);
    const first = new URL((await initial.json()).link).searchParams.get("token")!;
    const [target] = await getDb().select({ id: users.id }).from(users).where(eq(users.email, email));
    const path = "/users/" + target.id;
    const patch = (action: string) => patchUser(req(path, "PATCH", superCookie, { action }), context(target.id));
    const resent = await patch("resend-invite");
    expect(resent.status).toBe(200);
    const second = new URL((await resent.json()).link).searchParams.get("token")!;
    expect(second).not.toBe(first);
    expect((await setPassword(acceptInvite, first)).status).toBe(400);
    expect((await patch("cancel-invite")).status).toBe(200);
    expect((await setPassword(acceptInvite, second)).status).toBe(400);
    expect(await getDb().$count(users, eq(users.id, target.id))).toBe(1);
    const events = await getDb().select({ action: auditLogs.action, metadata: auditLogs.metadata })
      .from(auditLogs).where(eq(auditLogs.targetId, target.id));
    expect(events.map(({ action }) => action)).toEqual(expect.arrayContaining(["user.invite_resent", "user.invite_cancelled"]));
    expect(JSON.stringify(events)).not.toContain(second);
  });

  it("kirim ulang dan pembatalan undangan pendaftaran membatalkan token sebelumnya", async () => {
    const email = "cancel-registration@example.com";
    const change = (action: string) => reviewRegistration(req("/users/registration", "POST", superCookie, {
      action, email,
    }), undefined);
    const initial = await change("invite");
    expect(initial.status).toBe(200);
    const first = new URL((await initial.json()).link).searchParams.get("invite")!;
    const resent = await change("resend-invite");
    expect(resent.status).toBe(200);
    const second = new URL((await resent.json()).link).searchParams.get("invite")!;
    const rows = await getDb().select().from(registrationInvites).where(eq(registrationInvites.email, email));
    expect(rows.find((row) => row.tokenHash === digest(first))?.usedAt).toBeTruthy();
    const pending = rows.find((row) => row.tokenHash === digest(second));
    expect(pending?.usedAt).toBeNull();
    expect(+pending!.expiresAt - Date.now()).toBeGreaterThan(6 * 24 * 60 * 60_000);
    expect(JSON.stringify(rows)).not.toContain(second);
    expect((await change("cancel-invite")).status).toBe(200);
    const [cancelled] = await getDb().select().from(registrationInvites).where(eq(registrationInvites.tokenHash, digest(second)));
    expect(cancelled.usedAt).toBeTruthy();
    const events = await getDb().select({ action: auditLogs.action, metadata: auditLogs.metadata })
      .from(auditLogs).where(eq(auditLogs.targetId, email));
    expect(events.map(({ action }) => action)).toEqual(expect.arrayContaining(["registration.invite_resent", "registration.invite_cancelled"]));
    expect(JSON.stringify(events)).not.toContain(second);
  });

  it("membatasi lima percobaan per pasangan IP dan email", async () => {
    const email = "rate-limit@example.com";
    const attempt = () => login(req("/login", "POST", undefined, { email, password: "Invalid password" }), undefined);
    for (let index = 0; index < 5; index++) {
      const result = await attempt();
      expect(result.status).toBe(401);
      expect(await result.json()).toEqual({ error: "INVALID_CREDENTIALS" });
    }
    expect((await attempt()).status).toBe(429);
    const [{ ipHash }] = await getDb().select({ ipHash: auditLogs.ipHash }).from(auditLogs)
      .where(eq(auditLogs.action, "auth.login_denied"));
    const key = limitKey("login", email, ipHash!);
    await getDb().update(authRateLimits).set({ windowStart: sql`now() - interval '16 minutes'`, failures: 9 })
      .where(eq(authRateLimits.key, key));
    expect((await attempt()).status).toBe(401);
    const [bucket] = await getDb().select().from(authRateLimits).where(eq(authRateLimits.key, key));
    expect(bucket.lockedUntil?.getTime()).toBeGreaterThan(Date.now());
    expect((await attempt()).status).toBe(429);
  }, 10_000);

  it("menyegel rahasia TOTP dan hanya memvalidasi tantangan sekali", async () => {
    const user = await fixture();
    const start = await patchProfile(req("/profile", "PATCH", user.cookie, { action: "start-2fa", currentPassword: fixturePassword }), undefined);
    expect(start.status).toBe(200);
    const data = await start.json();
    const body = { action: "confirm-2fa", challenge: data.challenge, code: await generate({ secret: data.secret }) };
    expect((await verifyTotp(req("/verify", "POST", undefined, body), undefined)).status).toBe(401);
    const complete = await patchProfile(req("/profile", "PATCH", user.cookie, body), undefined);
    expect(complete.status).toBe(200);
    expect((await patchProfile(req("/profile", "PATCH", sessionFrom(complete), body), undefined)).status).toBe(401);
    const [account] = await getDb().select().from(users).where(eq(users.id, user.id));
    expect(account.totpEnabled).toBe(true);
    expect(account.totpSecret).not.toBe(data.secret);
    expect(openTotp(account.totpSecret!, user.id)).toBe(data.secret);

    const loginResult = await login(req("/login", "POST", undefined, { email: user.email, password: fixturePassword }), undefined);
    expect(loginResult.headers.get("Set-Cookie")).toBeNull();
    const loginData = await loginResult.json();
    expect(loginData.stage).toBe("verify");
    expect((await verifyTotp(req("/verify", "POST", undefined, { challenge: loginData.challenge, code: body.code }), undefined)).status).toBe(401);

    const reset = await patchUser(req("/users/" + user.id, "PATCH", superCookie, { action: "reset-2fa" }), context(user.id));
    expect(reset.status).toBe(200);
    expect((await getProfile(req("/profile", "GET", sessionFrom(complete)), undefined)).status).toBe(401);
  });
});


describe("Tester dan kebijakan sesi", () => {
  it("membuat tester, mensimulasikan izin, mencabut sesi, dan menghapus tester", async () => {
    const created = await inviteUser(req("/users", "POST", superCookie, { dummy: true, name: "Tester", permissions: ["post:read"] }), undefined);
    expect(created.status).toBe(201);
    const { link } = await created.json();
    const [tester] = await getDb().select().from(users).where(eq(users.isDummy, true));
    const patch = (body: unknown) => patchUser(req("/users/" + tester.id, "PATCH", superCookie, body), context(tester.id));
    const result = await patch({ action: "simulate-dummy" });
    expect((await result.json()).simulation).toMatchObject({ "post:read": true, "post:publish": false });
    expect((await setPassword(acceptInvite, new URL(link).searchParams.get("token")!)).status).toBe(200);
    const signedIn = await login(req("/login", "POST", undefined, { email: tester.email, password: fixturePassword }), undefined);
    const cookie = sessionFrom(signedIn);
    expect(cookie).toBeTruthy();
    expect((await patch({ action: "update", active: false })).status).toBe(200);
    expect((await getProfile(req("/profile", "GET", cookie), undefined)).status).toBe(401);
    expect((await patch({ action: "update", active: true })).status).toBe(200);
    expect((await patch({ action: "delete-dummy" })).status).toBe(200);
    expect(await getDb().$count(users, eq(users.id, tester.id))).toBe(0);
  });

  it("membatasi sesi lama dan menerapkan 2FA wajib pada akun biasa", async () => {
    const user = await fixture();
    const patch = (body: unknown) => patchUser(req("/users/" + user.id, "PATCH", superCookie, body), context(user.id));
    expect((await patch({ action: "update", sessionLimit: 1 })).status).toBe(200);
    const signIn = () => login(req("/login", "POST", undefined, { email: user.email, password: fixturePassword }), undefined);
    const older = sessionFrom(await signIn());
    const current = sessionFrom(await signIn());
    expect((await getProfile(req("/profile", "GET", older), undefined)).status).toBe(401);
    expect((await getProfile(req("/profile", "GET", current), undefined)).status).toBe(200);
    expect((await patch({ action: "update", requireTotp: true })).status).toBe(200);
    const response = await signIn();
    expect((await response.json()).stage).toBe("enroll");
    expect(response.headers.get("Set-Cookie")).toBeNull();
  });
});

describe("Pendaftaran dan login modern", () => {

  it("membatasi pendaftaran tertutup ke email undangan dan menyimpan penolakan", async () => {
    const admin = (body: unknown) => reviewRegistration(req("/registration", "POST", superCookie, body), undefined);
    expect((await admin({ action: "policy", policy: { open: false } })).status).toBe(200);
    vi.stubEnv("AUTH_TRUST_CLOUDFLARE", "true");
    try {
      const invited = await admin({ action: "invite", email: "private-author@example.com" });
      expect(invited.status).toBe(200);
      const invite = new URL((await invited.json()).link).searchParams.get("invite");
      const applicant = {
        firstName: "Calon", lastName: "Editor", email: "private-author@example.com",
        password: " Test1234 ", confirmPassword: " Test1234 ", phone: "081333456789", contribution: "Editor", reason: "Menyunting artikel", fingerprint: "b".repeat(64),
      };
      const send = (extra: Record<string, unknown>) => {
        const headers = { "cf-connecting-ip": "192.0.2.30", "Content-Type": "application/json", Origin: base };
        const url = new URL("/register", base);
        const captcha = challengeFor(new Request(url, { headers }));
        return submitRegistration(new Request(url, { method: "POST", headers,
          body: JSON.stringify({ ...applicant, ...extra, captcha }),
        }), undefined);
      };
      for (const extra of [{}, { invite, email: "wrong@example.com" }]) {
        await getDb().delete(authRateLimits);
        expect((await send(extra)).status).toBe(422);
      }
      await getDb().delete(authRateLimits);
      expect((await send({ invite })).status).toBe(201);
      await getDb().delete(authRateLimits);
      expect((await send({ invite })).status).toBe(422);
      const [row] = await getDb().select().from(registrationRequests).where(eq(registrationRequests.email, applicant.email));
      expect((await admin({ action: "reject", id: row.id, reason: "Belum sesuai kebutuhan" })).status).toBe(200);
      const [rejected] = await getDb().select().from(registrationRequests).where(eq(registrationRequests.id, row.id));
      expect(rejected).toMatchObject({ status: "rejected", userId: null, reviewReason: "Belum sesuai kebutuhan" });
      expect((await inviteUser(req("/users", "POST", superCookie, { name: "Rejected", email: applicant.email, permissions: [] }), undefined)).status).toBe(409);
    } finally {
      vi.stubEnv("AUTH_TRUST_CLOUDFLARE", "false");
      await admin({ action: "policy", policy: {} });
      await getDb().delete(authRateLimits);
    }
  });

  it("menolak email sementara dan perangkat/IP ganda, lalu mengizinkan OTP email akun approved", async () => {
    const applicant = {
      firstName: "Calon", lastName: "Penulis", email: "modern@example.com", phone: "081234567890",
      password: " Test1234 ", confirmPassword: " Test1234 ", contribution: "Author", reason: "Menulis tutorial blog", fingerprint: "a".repeat(64),
    };
    const post = (path: string, values: Record<string, unknown>, answer?: string) =>
      req(path, "POST", undefined, { ...values, captcha: challengeFor(new Request(base), answer) });
    expect((await submitRegistration(post("/register", { ...applicant, email: "temporary@mailinator.com" }), undefined)).status).toBe(422);
    await getDb().delete(authRateLimits);
    expect((await submitRegistration(post("/register", applicant, "000000"), undefined)).status).toBe(422);
    await getDb().delete(authRateLimits);
    expect((await submitRegistration(post("/register", applicant), undefined)).status).toBe(201);
    expect(await getDb().$count(users, eq(users.email, applicant.email))).toBe(0);
    await getDb().delete(authRateLimits);
    expect((await submitRegistration(post("/register", { ...applicant, email: "duplicate@example.com", phone: "081234567891" }), undefined)).status).toBe(409);

    const [pending] = await getDb().select().from(registrationRequests).where(eq(registrationRequests.email, applicant.email));
    expect(pending.status).toBe("pending");
    expect(pending.passwordHash).toBeTruthy();
    const signIn = () => login(req("/login", "POST", undefined, { email: applicant.email, password: applicant.password }), undefined);
    expect((await signIn()).status).toBe(401);
    const approval = { action: "approve", id: pending.id, role: "Author", permissions: ["post:create", "post:update:own"] };
    expect((await reviewRegistration(req("/registration", "POST", superCookie, approval), undefined)).status).toBe(200);
    expect((await signIn()).status).toBe(200);
    const listed = await listUsers(req("/users", "GET", superCookie), undefined);
    expect(listed.status).toBe(200);
    const accounts = await listed.json();
    expect(accounts).toEqual(expect.arrayContaining([
      expect.objectContaining({ email: applicant.email, verified: true, registrationRole: "Author" }),
      expect.objectContaining({ id: superId, verified: true, registrationRole: null }),
    ]));
    expect((await reviewRegistration(req("/registration", "POST", superCookie, approval), undefined)).status).toBe(409);
    expect(await getDb().$count(auditLogs, eq(auditLogs.action, "registration.blocked"))).toBeGreaterThanOrEqual(3);

    const sandbox = () => getHandler("settings/otp", "PATCH");
    const toggle = (enabled: boolean) => sandbox()(req("/settings/otp", "PATCH", superCookie,
      { channel: "sandbox", enabled }), { params: Promise.resolve({}) });
    expect((await toggle(true)).status).toBe(200);
    const publishedCodes = vi.spyOn(console, "info").mockImplementation(() => {});
    try {
      const emailOtp = { method: "emailOtp", email: applicant.email };
      const sent = await otp(post("/otp", emailOtp), undefined);
      expect(sent.status).toBe(200);
      expect(await sent.json()).toEqual({ stage: "sent", retryAfterSeconds: 60 });
      const codeFor = async (channel: string) => vi.waitFor(() => {
        const code = publishedCodes.mock.calls.findLast((call) => call[1]?.channel === channel)?.[1]?.code as string | undefined;
        expect(code).toMatch(/^\d{6}$/);
        return code!;
      });
      const expiredCode = await codeFor("email");
      expect((await otp(post("/otp", emailOtp), undefined)).status).toBe(429);
      await getDb().update(otpChallenges).set({ expiresAt: sql`now() - interval '1 second'`,
        lastSentAt: sql`now() - interval '61 seconds'` }).where(eq(otpChallenges.channel, "email"));
      expect((await otp(post("/otp", { ...emailOtp, code: expiredCode }), undefined)).status).toBe(401);
      publishedCodes.mockClear();
      expect((await otp(post("/otp", emailOtp), undefined)).status).toBe(200);
      const emailCode = await codeFor("email");
      const verified = await otp(post("/otp", { ...emailOtp, code: emailCode }), undefined);
      expect(verified.status).toBe(200);
      const cookie = sessionFrom(verified);
      expect(cookie).toBeTruthy();
      expect((await otp(post("/otp", { ...emailOtp, code: emailCode }), undefined)).status).toBe(401);

      await getDb().delete(authRateLimits);
      const phoneOtp = { method: "phoneOtp", phone: applicant.phone };
      expect((await otp(post("/otp", phoneOtp), undefined)).status).toBe(200);
      const phoneCode = await codeFor("whatsapp");
      expect(phoneCode).toBeTruthy();
      const [challengeRow] = await getDb().select().from(otpChallenges).where(eq(otpChallenges.channel, "whatsapp"));
      expect(challengeRow.codeHash).toMatch(/^[a-f0-9]{64}$/);
      expect(challengeRow.codeHash).not.toBe(phoneCode);
      const phoneVerified = await otp(post("/otp", { ...phoneOtp, code: phoneCode }), undefined);
      expect(phoneVerified.status).toBe(200);
      expect(sessionFrom(phoneVerified)).toBeTruthy();

      await getDb().update(otpChallenges).set({ lastSentAt: sql`now() - interval '61 seconds'` })
        .where(eq(otpChallenges.channel, "whatsapp"));
      publishedCodes.mockClear();
      expect((await otp(post("/otp", phoneOtp), undefined)).status).toBe(200);
      const nextPhoneCode = await codeFor("whatsapp");
      const wrong = nextPhoneCode === "000000" ? "000001" : "000000";
      const attempts = await Promise.all(Array.from({ length: 5 }, () => otp(post("/otp", { ...phoneOtp, code: wrong }), undefined)));
      expect(attempts.map(({ status }) => status)).toEqual(Array(5).fill(401));
      expect((await otp(post("/otp", { ...phoneOtp, code: nextPhoneCode }), undefined)).status).toBe(401);
      const [locked] = await getDb().select({ attempts: otpChallenges.attempts, consumedAt: otpChallenges.consumedAt })
        .from(otpChallenges).where(eq(otpChallenges.attempts, 5));
      expect(locked?.consumedAt).toBeInstanceOf(Date);
      expect(await getDb().$count(auditLogs, eq(auditLogs.action, "auth.otp_locked"))).toBe(1);

      const setup = await patchProfile(req("/profile", "PATCH", cookie, { action: "start-2fa", currentPassword: applicant.password }), undefined);
      expect(setup.status).toBe(200);
      const { challenge, secret, qr } = await setup.json();
      expect(qr).toMatch(/^data:image\/png;base64,/);
      const result = await patchProfile(req("/profile", "PATCH", cookie, {
        action: "confirm-2fa", challenge, code: await generate({ secret }),
      }), undefined);
      expect(result.status).toBe(200);
      const { recoveryCodes } = await result.json();
      expect(recoveryCodes).toHaveLength(8);
      const [account] = await getDb().select().from(users).where(eq(users.email, applicant.email));
      expect(account.recoveryHashes).toHaveLength(8);
      expect(account.recoveryHashes).not.toContain(recoveryCodes[0]);
      const recoveryLogin = { identifier: applicant.phone, code: recoveryCodes[0] };
      expect((await directFactor(post("/authenticator", recoveryLogin), undefined)).status).toBe(200);
      expect((await directFactor(post("/authenticator", recoveryLogin), undefined)).status).toBe(401);
    } finally {
      publishedCodes.mockRestore();
      await getDb().delete(siteSettings).where(eq(siteSettings.key, "auth.otpDelivery"));
    }
  }, 20_000);
  it("membatalkan challenge gagal kirim dan melaporkan gangguan per kanal tanpa data penerima", async () => {
    const previousWebhook = process.env.AUTH_PHONE_OTP_WEBHOOK;
    vi.stubEnv("AUTH_PHONE_OTP_WEBHOOK", "https://gateway.test/send");
    const gateway = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("gateway-private-detail", { status: 502 }));
    const target = "+628888000000";
    try {
      const challenge = await startOtp("whatsapp", target, { ipHash: digest("delivery-test"), userAgent: null }, true);
      await challenge.deliver!();
      expect(gateway).toHaveBeenCalledTimes(1);
      expect(gateway.mock.calls[0][1]).toMatchObject({ method: "POST", redirect: "error" });
      const [stored] = await getDb().select({ consumedAt: otpChallenges.consumedAt }).from(otpChallenges)
        .where(eq(otpChallenges.target, target));
      expect(stored.consumedAt).toBeInstanceOf(Date);
      const status = await otpStatus(req("/api/auth/otp?channel=whatsapp"), undefined);
      expect(await status.json()).toEqual({ deliveryIssue: true });
      const invalid = await otpStatus(req("/api/auth/otp?channel=whatsapp&target=unknown"), undefined);
      expect(invalid.status).toBe(400);
    } finally {
      gateway.mockRestore();
      vi.stubEnv("AUTH_PHONE_OTP_WEBHOOK", previousWebhook);
    }
  });

});

it("isolates drafts, rejects unsafe links and verifies publishing through the resource API",async()=>{
  const actor=await fixture(["taxonomy:manage"]);
  for(const kind of ["downloads","interviews"] as const){
    const path="/api/admin/"+kind;
    const data={...resources[kind],slug:"new-"+kind};
    const unsafe=kind==="downloads"?{demoUrl:"javascript:alert(1)"}:{referencesJson:[{label:"Read",url:"data:text/html,bad"}]};
    const context={params:Promise.resolve({})};
    const create=getHandler(kind,"POST");
    expect((await create(req(path,"POST",actor.cookie,{...data,...unsafe}),context)).status).toBe(400);
    expect((await create(req(path,"POST",actor.cookie,data,"https://wrong.test"),context)).status).toBe(403);
    const {id}=await (await create(req(path,"POST",actor.cookie,data),context)).json();
    const list=kind==="downloads"?publishedDownloads:publishedInterviews;
    const visible=async()=> (await (await list(req("/api/"+kind),{})).json()).some((item:{id:string})=>item.id===id);
    expect(await visible()).toBe(false);
    for (const status of ["published","draft"]){
      const response=await getHandler(kind+"/[id]","PATCH")(req(path+"/"+id,"PATCH",actor.cookie,{status}),{params:Promise.resolve({id})});
      expect(response.status).toBe(200);
      expect(await visible()).toBe(status==="published");
    }
  }
});
