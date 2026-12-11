import "server-only";
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";
import { promisify } from "node:util";
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { practiceRateLimits, practiceSessions, practiceUsers, practiceWorkspaces } from "@/db/practice-schema";
import { isDisposableEmail } from "@/lib/practice/rules";
import type { PracticeProfile, loginInput, registerInput } from "@/lib/practice/schemas";
import type { z } from "zod";
import { PracticeError, unauthorized } from "./errors";
import { activeWorkspace, ensurePracticeEnabled, lockPracticeData } from "./workspace";

const deriveKey = promisify(scrypt) as (password: string, salt: string, length: number) => Promise<Buffer>;
const tokenPattern = /^[\da-f]{64}$/;
const hash = (value: string) => createHash("sha256").update(value).digest("hex");
export const sessionSeconds = 2 * 60 * 60;
const demoLifetime = 24 * 60 * 60 * 1000;
const windowSeconds = 15 * 60;

const profileFields = {
  id: practiceUsers.id, name: practiceUsers.name, email: practiceUsers.email, demo: practiceUsers.demo,
};

function ipBucket(headers: Headers) {
  const forwarded = process.env.AUTH_TRUST_CLOUDFLARE === "true"
    ? headers.get("cf-connecting-ip")
    : process.env.AUTH_TRUST_FORWARDED_FOR === "true"
      ? headers.get("x-forwarded-for")?.split(",").at(-1)?.trim()
      : null;
  return forwarded && isIP(forwarded) ? forwarded : "unknown";
}

export async function rateLimit(action: "login" | "register", headers: Headers) {
  const value = Number(action === "login" ? process.env.PRACTICE_LOGIN_LIMIT : process.env.PRACTICE_REGISTER_LIMIT);
  const fallback = action === "login" ? 600 : 300;
  const limit = Number.isSafeInteger(value) && value > 0 && value <= 100_000 ? value : fallback;
  const now = new Date();
  const expiresAt = new Date((Math.floor(now.getTime() / (windowSeconds * 1000)) + 1) * windowSeconds * 1000);
  const key = hash(action + ":" + ipBucket(headers) + ":" + expiresAt.toISOString());
  const [row] = await getDb().insert(practiceRateLimits).values({ key, count: 1, expiresAt })
    .onConflictDoUpdate({
      target: practiceRateLimits.key, set: { count: sql`${practiceRateLimits.count} + 1` },
      setWhere: sql`${practiceRateLimits.count} < ${limit}`,
    }).returning({ count: practiceRateLimits.count });
  if (!row) throw new PracticeError(429, "RATE_LIMITED", "Batas percobaan tercapai. Coba lagi setelah jeda.", null,
    Math.max(1, Math.ceil((expiresAt.getTime() - now.getTime()) / 1000)));
}

export async function register(input: z.output<typeof registerInput>) {
  if (isDisposableEmail(input.email)) {
    const message = "Gunakan alamat email selain layanan email sementara.";
    throw new PracticeError(422, "DISPOSABLE_EMAIL_NOT_ALLOWED", message, { email: [message] });
  }
  const salt = randomBytes(16).toString("hex");
  const passwordHash = salt + ":" + (await deriveKey(input.password, salt, 64)).toString("hex");
  return getDb().transaction(async (tx) => {
    await lockPracticeData(tx);
    await ensurePracticeEnabled(tx);
    const [user] = await tx.insert(practiceUsers).values({ name: input.name, email: input.email, passwordHash })
      .onConflictDoNothing({ target: practiceUsers.email }).returning(profileFields);
    if (!user) {
      const message = "Email sudah terdaftar di lab.";
      throw new PracticeError(409, "EMAIL_ALREADY_EXISTS", message, { email: [message] });
    }
    const [workspace] = await tx.insert(practiceWorkspaces).values({ userId: user.id }).returning({ id: practiceWorkspaces.id });
    return { ...user, workspaceId: workspace.id };
  });
}

export async function login({ email, password }: z.output<typeof loginInput>) {
  const [user] = await getDb().select({ ...profileFields, passwordHash: practiceUsers.passwordHash })
    .from(practiceUsers).where(eq(practiceUsers.email, email));
  const [salt, expected] = user?.passwordHash.split(":") ?? ["practice-unknown-account", "0".repeat(128)];
  const matches = timingSafeEqual(await deriveKey(password, salt, 64), Buffer.from(expected, "hex"));
  if (!user || !matches) throw new PracticeError(401, "INVALID_CREDENTIALS", "Email atau kata sandi latihan salah.");
  const { id, name, demo } = user;
  const token = randomBytes(32).toString("hex");
  const now = Date.now();
  return getDb().transaction(async (tx) => {
    await lockPracticeData(tx);
    await ensurePracticeEnabled(tx);
    const [workspace] = demo
      ? await tx.insert(practiceWorkspaces).values({ userId: id, expiresAt: new Date(now + demoLifetime) })
        .returning({ id: practiceWorkspaces.id })
      : await tx.select({ id: practiceWorkspaces.id }).from(practiceWorkspaces)
        .where(and(eq(practiceWorkspaces.userId, id), isNull(practiceWorkspaces.expiresAt)));
    if (!workspace) throw unauthorized();
    await tx.insert(practiceSessions).values({
      tokenHash: hash(token), workspaceId: workspace.id, expiresAt: new Date(now + sessionSeconds * 1000),
    });
    return {
      user: { id, name, email, demo, workspaceId: workspace.id },
      access_token: token, token_type: "Bearer" as const, expires_in: sessionSeconds,
    };
  });
}

export async function sessionProfile(token: string | undefined): Promise<PracticeProfile | undefined> {
  if (!token || !tokenPattern.test(token)) return undefined;
  const [profile] = await getDb().select({ ...profileFields, workspaceId: practiceWorkspaces.id }).from(practiceSessions)
    .innerJoin(practiceWorkspaces, eq(practiceWorkspaces.id, practiceSessions.workspaceId))
    .innerJoin(practiceUsers, eq(practiceUsers.id, practiceWorkspaces.userId))
    .where(and(eq(practiceSessions.tokenHash, hash(token)), gt(practiceSessions.expiresAt, new Date()), activeWorkspace()));
  return profile;
}

export async function logout(token: string) {
  await getDb().delete(practiceSessions).where(eq(practiceSessions.tokenHash, hash(token)));
  return { loggedOut: true };
}

export async function cleanExpiredPracticeData() {
  await getDb().transaction(async (tx) => {
    const result = await tx.execute<{ locked: boolean }>(sql`select pg_try_advisory_xact_lock(18463, 71) as locked`);
    if (!result.rows[0].locked) return;
    await lockPracticeData(tx);
    await tx.execute(sql`delete from practice_sessions where token_hash in (
      select token_hash from practice_sessions where expires_at <= now() order by expires_at limit 100 for update skip locked
    )`);
    await tx.execute(sql`delete from practice_rate_limits where key in (
      select key from practice_rate_limits where expires_at <= now() order by expires_at limit 100 for update skip locked
    )`);
    await tx.execute(sql`delete from practice_workspaces where id in (
      select id from practice_workspaces where expires_at <= now() order by expires_at limit 20 for update skip locked
    )`);
  });
}
