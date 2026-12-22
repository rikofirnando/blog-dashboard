import { assertions, requestPath } from "@/lib/practice/console";
import { base as prefix, endpoints } from "@/lib/practice/endpoints";
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import { eq, sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { GET, POST, PATCH, DELETE, PUT, HEAD } from "@/app/api/practice/[[...path]]/route";
import { closePool, getDb } from "@/db/client";
import { practiceSessions, practiceSettings, practiceWorkspaces } from "@/db/practice-schema";
import { auditLogs, sessions, users } from "@/db/schema";
import { digest, newToken } from "@/server/auth/crypto";
import { managePractice } from "@/server/services/practice-administration";
import { demoCredentials, type PracticeEnvelope } from "@/lib/practice/schemas";

const base = "https://practice.test";
const handlers = { GET, POST, PATCH, DELETE, PUT, HEAD };
type Method = keyof typeof handlers;
type Login = { access_token: string; token_type: string; expires_in: number; user: { workspaceId: number } };
let container: StartedPostgreSqlContainer;

beforeAll(async () => {
  container = await new PostgreSqlContainer("postgres:16-alpine").start();
  vi.stubEnv("DATABASE_URL", container.getConnectionUri());
  vi.stubEnv("APP_URL", base);
  await migrate(getDb(), { migrationsFolder: "./drizzle" });
}, 120_000);
afterAll(async () => {
  await closePool();
  await container?.stop();
  vi.unstubAllEnvs();
}, 30_000);

function request(path: string, method: Method, body?: unknown, token?: string, headers?: HeadersInit) {
  const url = new URL("/api/practice/" + path, base);
  const requestHeaders = new Headers(headers);
  if (body !== undefined) requestHeaders.set("content-type", "application/json");
  if (token) requestHeaders.set("authorization", "Bearer " + token);
  return handlers[method](new NextRequest(url, {
    method, headers: requestHeaders, body: body === undefined ? undefined : JSON.stringify(body),
  }), { params: Promise.resolve({ path: url.pathname.slice("/api/practice/".length).split("/") }) });
}
async function data<T>(response: Response, status: number) {
  const envelope = await response.json() as PracticeEnvelope<T>;
  expect(response.status, JSON.stringify(envelope)).toBe(status);
  expect(response.headers.get("cache-control")).toBe("no-store");
  if (!envelope.success) throw new Error(envelope.error.code);
  return envelope;
}
async function error(response: Response, status: number, code: string) {
  expect(response.status).toBe(status);
  expect(response.headers.get("cache-control")).toBe("no-store");
  const envelope = await response.json();
  expect(envelope).toMatchObject({ success: false, error: { code }, data: null, meta: null });
  return envelope.error.details;
}
async function demo() {
  const result = await data<Login>(await request("auth/login", "POST", demoCredentials), 200);
  return result.data;
}

const checkout = {
  address: { recipient: "Peserta Fiktif", phone: "08000000000", street: "Jalan Contoh 1", city: "Jakarta", postalCode: "11000" },
  courier: "NEXT_DAY", paymentMethod: "QRIS", promoCode: "QAHEMAT10",
};
const customProduct = {
  name: "Produk Uji & Édition", price: 24_999, stock: 6, category: "Books", availableDate: "2025-01-01", description: "Katalog milik peserta.",
};

it("menjalankan preset Workbench dengan cookie Shop dan Bearer pada workspace yang sama", async () => {
  let cookie = "";
  let bearer = "";
  async function execute(method: Method, path: string, index = 0, useCookie = false) {
    const endpoint = endpoints.find(e => e.method === method && e.path === path)!;
    const scenario = endpoint.scenarios[index];
    const params = scenario.params ?? {};
    const target = requestPath(endpoint, params)!;
    const response = await request(target.slice(prefix.length + 1), method, scenario.body,
      useCookie ? undefined : bearer, { origin: base, ...(useCookie && { cookie }) });
    if (path === "/auth/login") cookie = response.headers.get("set-cookie")!.split(";")[0];
    const raw = await response.text();
    const json = method === "HEAD" ? {} : JSON.parse(raw);
    const checks = assertions(endpoint, scenario, {
      status: response.status, bodyLength:raw.length, json, headers: Object.fromEntries(response.headers), ms: 0, kb: "0",
    }, params);
    expect(checks.filter(check => !check.value)).toEqual([]);
    return json.data;
  }
  await execute("GET", "/products");
  await execute("GET", "/products", 3);
  bearer = (await execute("POST", "/auth/login")).access_token;
  await execute("HEAD", "/products");
  await execute("HEAD", "/products/{id}");
  await execute("HEAD", "/products/{id}",1);
  await execute("PUT", "/products/{id}",1);
  await execute("PUT", "/products/{id}",2);
  await execute("PATCH", "/products/{id}");
  await execute("POST", "/cart/items");
  expect((await execute("GET", "/cart", 0, true)).count).toBe(1);
  const order = await execute("POST", "/checkout");
  expect((await execute("GET", "/orders", 0, true))[0].id).toBe(order.id);
  expect((await execute("GET", "/cart", 0, true)).count).toBe(0);
});

it("menyediakan seed, pagination stabil, validasi query dan kuota produk secara transaksional", async () => {
  const first = await data<{ id: number }[]>(await request("products", "GET"), 200);
  expect(first.data.map((item) => item.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  expect(first.meta).toEqual({ limit: 10, offset: 0, total: 24 });
  const next = await data<{ id: number }[]>(await request("products?limit=100&offset=10", "GET"), 200);
  expect(next.data.at(-1)?.id).toBe(24);
  const unavailable = await data<{ id: number }[]>(await request("products?inStock=false", "GET"), 200);
  expect(unavailable.data.map((item) => item.id)).toEqual([3, 6, 12, 18, 23]);
  const invalid = await error(await request("products?limit=101&offset=-1", "GET"), 400, "VALIDATION_ERROR");
  expect(Object.keys(invalid)).toEqual(["limit", "offset"]);
  const { access_token: token } = await demo();
  for (let i = 0; i < 49; i++) await data(await request("products", "POST", customProduct, token), 201);
  const concurrent = await Promise.all([request("products", "POST", customProduct, token), request("products", "POST", customProduct, token)]);
  expect(concurrent.map((result) => result.status).sort()).toEqual([201, 409]);
  await error(concurrent.find((result) => result.status === 409)!, 409, "LIMIT_REACHED");
});

it("memisahkan akun, cookie, hash sesi dan registrasi; login demo membuat workspace baru", async () => {
  const payload = { name: "Peserta Fiktif", email: "PESERTA@example.com", password: "Practice123", confirmPassword: "Practice123", acceptTerms: true };
  await error(await request("auth/register", "POST", { ...payload, email: "user@DEMO.YOPMAIL.COM" }), 422, "DISPOSABLE_EMAIL_NOT_ALLOWED");
  const registered = await data<{ workspaceId: number; email: string }>(await request("auth/register", "POST", payload), 201);
  expect(registered.data.email).toBe("peserta@example.com");
  expect(registered.data).not.toHaveProperty("passwordHash");
  await error(await request("auth/register", "POST", payload), 409, "EMAIL_ALREADY_EXISTS");

  const response = await request("auth/login", "POST", { email: payload.email, password: payload.password }, undefined, { origin: base });
  const cookie = response.headers.get("set-cookie")!;
  expect(cookie).toContain("HttpOnly; SameSite=Lax; Max-Age=7200; Secure");
  const { data: login } = await data<Login>(response, 200);
  expect(login).toMatchObject({ expires_in: 7200, token_type: "Bearer", user: { workspaceId: registered.data.workspaceId } });
  const stored = await getDb().select().from(practiceSessions).where(eq(practiceSessions.workspaceId, login.user.workspaceId));
  expect(stored[0].tokenHash).not.toEqual(login.access_token);
  const session = cookie.split(";")[0];
  await error(await request("auth/me", "GET", undefined, undefined, { cookie: "__Host-riko-session=" + login.access_token }), 401, "UNAUTHORIZED");
  await data(await request("auth/me", "GET", undefined, undefined, { cookie: session }), 200);
  await error(await request("auth/logout", "POST", undefined, undefined, { cookie: session, origin: "https://elsewhere.test" }), 403, "INVALID_ORIGIN");
  await error(await request("workspace/reset", "POST", undefined, undefined, { cookie: session }), 403, "INVALID_ORIGIN");
  const logout = await request("auth/logout", "POST", undefined, undefined, { cookie: session, origin: base });
  expect(logout.headers.get("set-cookie")).toContain("Max-Age=0");
  await data(logout, 200);
  await error(await request("auth/me", "GET", undefined, login.access_token), 401, "UNAUTHORIZED");
  const next = await data<Login>(await request("auth/login", "POST", { email: payload.email, password: payload.password }), 200);
  expect(next.data.user.workspaceId).toBe(registered.data.workspaceId);

  const [one, two] = await Promise.all([demo(), demo()]);
  expect(one.user.workspaceId).not.toBe(two.user.workspaceId);
  await getDb().update(practiceWorkspaces).set({ expiresAt: new Date(0) }).where(eq(practiceWorkspaces.id, one.user.workspaceId));
  await getDb().update(practiceSessions).set({ expiresAt: new Date(0) }).where(eq(practiceSessions.workspaceId, two.user.workspaceId));
  await error(await request("auth/me", "GET", undefined, one.access_token), 401, "UNAUTHORIZED");
  await error(await request("auth/me", "GET", undefined, two.access_token), 401, "UNAUTHORIZED");
  expect(await getDb().$count(practiceWorkspaces, eq(practiceWorkspaces.id, one.user.workspaceId))).toBe(0);
  expect(await getDb().$count(practiceSessions, eq(practiceSessions.workspaceId, two.user.workspaceId))).toBe(0);
});

it("mengisolasi produk, cart, stok seed, pesanan dan reset workspace; pembayaran final hanya diproses sekali", async () => {
  const a = (await demo()).access_token;
  const b = (await demo()).access_token;
  const create = async (token: string) => (await data<{ id: number }>(await request("products", "POST", customProduct, token), 201)).data.id;
  const own = await create(a);
  const other = await create(b);
  for (const [path,status,header] of [["products",200,"x-total-count"],["products/"+own,200,"x-resource-id"],["products/2147483647",404,""]] as const) {
    const response = await request(path,"HEAD",undefined,a);
    expect(response.status).toBe(status);
    expect(await response.text()).toBe("");
    if (header) expect(response.headers.get(header)).toMatch(/^\d+$/);
  }
  await error(await request("products/1","PUT",customProduct,a),403,"SEED_PRODUCT_READONLY");
  await error(await request("products/"+own,"PUT",customProduct,b),404,"NOT_FOUND");
  for (const key of Object.keys(customProduct)) {
    const details = await error(await request("products/"+own,"PUT",{...customProduct,[key]:undefined},a),400,"VALIDATION_ERROR");
    expect(details).toHaveProperty(key);
  }
  const replaced = {...customProduct,stock:4,description:"Full replacement"};
  await data(await request("products/"+own,"PUT",replaced,a),200);
  expect((await data(await request("products/"+own,"GET",undefined,a),200)).data).toMatchObject(replaced);
  await error(await request("products/1", "PATCH", { stock: 3 }, a), 403, "SEED_PRODUCT_READONLY");
  await error(await request("products/1", "DELETE", undefined, a), 403, "SEED_PRODUCT_READONLY");
  await error(await request("products/" + own, "GET", undefined, b), 404, "NOT_FOUND");
  await error(await request("products/" + own, "PATCH", { stock: 5 }, b), 404, "NOT_FOUND");
  await error(await request("products/" + own, "DELETE", undefined, b), 404, "NOT_FOUND");
  await data(await request("products/" + own, "PATCH", { stock: 5 }, a), 200);
  await error(await request("cart/items", "POST", { productId: 6, quantity: 1 }, a), 409, "NOT_AVAILABLE_YET");
  await error(await request("cart/items", "POST", { productId: 3, quantity: 1 }, a), 409, "OUT_OF_STOCK");
  await error(await request("checkout", "POST", checkout, a), 400, "NO_ITEMS_SELECTED");

  const ownItem = await data<{ id: number }>(await request("cart/items", "POST", { productId: own, quantity: 1 }, a), 201);
  await error(await request("cart/items/" + ownItem.data.id, "PATCH", { selected: false }, b), 404, "NOT_FOUND");
  await data(await request("cart/items","POST",{productId:4,quantity:1},a),201);
  await data(await request("cart/items", "POST", { productId: 4, quantity: 2, selectOnly: true }, a), 200);
  await error(await request("checkout", "POST", { ...checkout, promoCode: "BOGUS" }, a), 422, "PROMO_INVALID");

  const order = (await data<{ id: number; invoice: string; total: number; items: { productId: number }[] }>(
    await request("checkout", "POST", checkout, a), 201,
  )).data;
  expect(order.invoice).toMatch(/^INV-\d{8}-[A-Z0-9]{6}$/);
  expect(order.total).toBe(1_653_200);
  expect(order.items.map((item) => item.productId)).toEqual([4]);
  const remaining = (await data<{ items: { selected: boolean }[] }>(await request("cart", "GET", undefined, a), 200)).data.items;
  expect(remaining).toMatchObject([{ id: ownItem.data.id, selected: false }]);
  const stock = async (token?: string) => (await data<{ stock: number }>(await request("products/4", "GET", undefined, token), 200)).data.stock;
  expect(await stock(a)).toBe(0);
  expect(await stock(b)).toBe(2);
  expect(await stock()).toBe(2);
  await error(await request("payments/simulate", "POST", { orderId: order.id, outcome: "PAID" }, b), 404, "NOT_FOUND");
  await error(await request("orders/" + order.id, "GET", undefined, b), 404, "NOT_FOUND");
  await data(await request("payments/simulate", "POST", { orderId: order.id, outcome: "PENDING" }, a), 200);
  const results = await Promise.all(Array.from({ length: 2 }, () =>
    request("payments/simulate", "POST", { orderId: order.id, outcome: "FAILED" }, a)));
  expect(results.map((result) => result.status).sort()).toEqual([200, 409]);
  await error(results.find((result) => result.status === 409)!, 409, "ORDER_FINAL");
  expect(await stock(a)).toBe(2);

  await data(await request("workspace/reset", "POST", undefined, a), 200);
  await error(await request("products/" + own, "GET", undefined, a), 404, "NOT_FOUND");
  await error(await request("orders/" + order.id, "GET", undefined, a), 404, "NOT_FOUND");
  await data(await request("products/" + other, "GET", undefined, b), 200);
  expect(await stock(a)).toBe(2);
});

it("membatasi saklar dan reset global ke Super Admin serta mengaudit perubahan", async () => {
  const details = { ipHash: "fixture", userAgent: null };
  const account = async (isSuperAdmin: boolean) => {
    const [user] = await getDb().insert(users).values({
      name: "Admin uji", email: String(isSuperAdmin) + "@practice.test", isSuperAdmin, totpEnabled: isSuperAdmin,
    }).returning({ id: users.id });
    const token = newToken();
    await getDb().insert(sessions).values({ id: digest(token), userId: user.id, expiresAt: new Date(Date.now() + 3_600_000) });
    return { token, id: user.id };
  };
  vi.stubEnv("AUTH_SECRET", "practice-integration-fixture-secret");
  const admin = await account(true);
  const member = await account(false);
  const demoUser = await demo();
  const fresh = (await data<{ id: number }>(await request("products", "POST", customProduct, demoUser.access_token), 201)).data;
  await expect(managePractice(demoUser.access_token, { intent: "reset" }, details)).rejects.toMatchObject({ status: 401 });
  await expect(managePractice(member.token, { intent: "reset" }, details)).rejects.toMatchObject({ status: 403 });
  await data(await request("products/" + fresh.id, "GET", undefined, demoUser.access_token), 200);
  await managePractice(admin.token, { intent: "reset" }, details);
  await error(await request("products/" + fresh.id, "GET", undefined, demoUser.access_token), 404, "NOT_FOUND");
  await data(await request("auth/me", "GET", undefined, demoUser.access_token), 200);
  await managePractice(admin.token, { intent: "settings", enabled: true, performanceEnabled: false }, details);
  const [settings] = await getDb().select().from(practiceSettings);
  expect(settings).toMatchObject({ enabled: true, performanceEnabled: false });
  const actors = await getDb().select({ action: auditLogs.action }).from(auditLogs).where(eq(auditLogs.actorId, admin.id));
  expect(actors.map(({ action }) => action).sort()).toEqual(["practice.global_reset", "practice.settings_updated"]);
});

it("menerapkan batas percobaan, flag lab, dan foreign key internal", async () => {
  vi.stubEnv("AUTH_TRUST_CLOUDFLARE", "true");
  vi.stubEnv("PRACTICE_LOGIN_LIMIT", "2");
  const headers = { "cf-connecting-ip": "192.0.2.15" };
  for (let i = 0; i < 2; i++) await error(await request("auth/login", "POST", { ...demoCredentials, password: "invalid" }, undefined, headers), 401, "INVALID_CREDENTIALS");
  const blocked = await request("auth/login", "POST", demoCredentials, undefined, headers);
  expect(Number(blocked.headers.get("retry-after"))).toBeGreaterThan(0);
  await error(blocked, 429, "RATE_LIMITED");
  const links = await getDb().execute<{ target: string }>(sql`select confrelid::regclass::text as target
    from pg_constraint where contype = 'f' and left(conrelid::regclass::text, 9) = 'practice_'`);
  expect(links.rows.length).toBeGreaterThan(0);
  expect(links.rows.every(({ target }) => target.startsWith("practice_"))).toBe(true);
  await getDb().update(practiceSettings).set({ enabled: false }).where(eq(practiceSettings.id, 1));
  await error(await request("products", "GET"), 404, "LAB_DISABLED");
});
