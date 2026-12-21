import { readFile } from "node:fs/promises";
import { PostgreSqlContainer } from "@testcontainers/postgresql";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { POST } from "../../src/app/api/newsletter/subscribe/route";
import { GET as preview, POST as confirm } from "../../src/app/api/newsletter/confirm/route";
import { GET as stopPreview, POST as unsubscribe } from "../../src/app/api/newsletter/unsubscribe/route";
import { closePool, getDb, getPool } from "../../src/db/client";
import { newsletterSubscribers, posts } from "../../src/db/schema";
import { digest } from "../../src/server/auth/crypto";
import { runNewsletter } from "../../src/server/services/newsletter";
import { sendEmail } from "../../src/server/services/smtp";

vi.mock("../../src/server/services/smtp", async (original) => ({
  ...await original<typeof import("../../src/server/services/smtp")>(), sendEmail: vi.fn(),
}));

const send = vi.mocked(sendEmail);
const origin = "https://blog.test";
let container: Awaited<ReturnType<PostgreSqlContainer["start"]>> | undefined;
beforeAll(async () => {
  container = await new PostgreSqlContainer("postgres:16-alpine").start();
  vi.stubEnv("DATABASE_URL", container.getConnectionUri());
  vi.stubEnv("AUTH_SECRET", "x".repeat(32));
  vi.stubEnv("ENCRYPTION_KEY", "a".repeat(64));
  vi.stubEnv("APP_URL", origin);
  vi.stubEnv("SMTP_URL", "");
  vi.stubEnv("SMTP_FROM", "news@example.org");
  vi.stubEnv("AUTH_TRUST_CLOUDFLARE", "true");
  await migrate(getDb(), { migrationsFolder: "./drizzle" });
  await getPool().query(await readFile("drizzle/0024_newsletter_subscribers.sql", "utf8"));
}, 90_000);
afterAll(async () => {
  await closePool();
  await container?.stop();
  vi.unstubAllEnvs();
});

function register(email = " Reader@Example.org ", ip = "192.0.2.1", website = "") {
  return POST(new Request(origin + "/api/newsletter/subscribe", { method: "POST",
    headers: { origin, "content-type": "application/json", "cf-connecting-ip": ip },
    body: JSON.stringify({ email, website }) }));
}

it("saves without SMTP, confirms once, sends only new posts once even with overlapping workers and permits rejoining", async () => {
  expect((await register(undefined, undefined, "trap")).status).toBe(400);
  const response = await register();
  expect(response.headers.get("X-Robots-Tag")).toContain("noindex");
  expect(await response.json()).toEqual({ status: "pending_config" });
  await runNewsletter();
  expect(send).not.toHaveBeenCalled();
  vi.stubEnv("SMTP_URL", "smtps://smtp.example.org");
  await Promise.all([runNewsletter(), runNewsletter()]);
  expect(send).toHaveBeenCalledTimes(1);
  const url = send.mock.calls[0][2].match(/https:\/\/[^\s]+/)![0];
  const [row] = await getDb().select().from(newsletterSubscribers);
  expect(row.email).toBe("reader@example.org");
  expect(row.confirmTokenHash).toBe(digest(new URL(url).searchParams.get("token")!));
  expect((await preview(new Request(url))).status).toBe(200);
  expect((await preview(new Request(url, { method: "HEAD" }))).status).toBe(200);
  const post = (href: string) => new Request(href, { method: "POST" });
  expect((await confirm(post(url))).status).toBe(200);
  expect((await confirm(post(url))).status).toBe(400);
  expect(await (await register()).json()).toEqual({ status: "already_subscribed" });
  const base = { contentJson: {}, contentHtml: "", publishedAt: new Date(Date.now() - 60000) };
  await getDb().insert(posts).values([
    { ...base, status: "published", title: "Older", permalink: "old" },
    { ...base, title: "Draft", permalink: "draft" },
  ]);
  await runNewsletter();
  expect(send).toHaveBeenCalledTimes(1);
  await getDb().insert(posts).values({ ...base, status: "published", publishedAt: new Date(), title: "Latest", permalink: "latest" });
  await Promise.all([runNewsletter(), runNewsletter()]);
  expect(send).toHaveBeenCalledTimes(2);
  const [, , body, headers] = send.mock.calls[1];
  expect(body).toContain("/p/latest");
  expect(body).not.toMatch(/Older|Draft/);
  const stop = headers!["List-Unsubscribe"].slice(1, -1);
  await getDb().insert(posts).values({ ...base, status: "published", publishedAt: new Date(), title: "Extra", permalink: "extra" });
  await runNewsletter();
  expect(send).toHaveBeenCalledTimes(2);
  expect((await stopPreview(new Request(stop, { method: "HEAD" }))).status).toBe(200);
  expect((await unsubscribe(post(stop))).status).toBe(200);
  expect(await (await register()).json()).toEqual({ status: "success" });
  expect((await unsubscribe(post(stop))).status).toBe(400);
  expect((await register(undefined, "192.0.2.2")).status).toBe(429);
  expect((await getDb().select().from(newsletterSubscribers))[0].status).toBe("pending");
});

it("limits a single IP across distinct emails", async () => {
  vi.stubEnv("SMTP_URL", "");
  for (let i = 0; i < 11; i++) {
    expect((await register(i + "@example.org", "192.0.2.3")).status).toBe(i < 10 ? 200 : 429);
  }
});

it("does not report delivery on SMTP failure and rejects expired confirmations", async () => {
  vi.stubEnv("SMTP_URL", "smtps://smtp.example.org");
  send.mockRejectedValueOnce(new Error("delivery failed"));
  const email = "failed@example.org";
  const failed = await register(email, "192.0.2.4");
  expect(failed.status).toBe(503);
  expect(await failed.json()).toEqual({ status: "error" });
  expect(await (await register(email, "192.0.2.4")).json()).toEqual({ status: "success" });
  const url = send.mock.calls.at(-1)![2].match(/https:\/\/[^\s]+/)![0];
  await getPool().query("update newsletter_subscribers set updated_at = now() - interval '49 hours' where email = $1", [email]);
  expect((await confirm(new Request(url, { method: "POST" }))).status).toBe(400);
});
