import { eq, lt, sql } from "drizzle-orm";
import { getDb } from "../../db/client";
import { authRateLimits } from "../../db/schema";
import type { Transaction } from "./security";
import { privateDigest } from "../auth/crypto";

const windowMs = 15 * 60_000;

export function limitKey(scope: string, identity: string, ipHash = "") {
  return privateDigest(JSON.stringify([scope, identity, ipHash]));
}

const searchWindowMs = 60_000;
export async function allowPublicSearch(ipHash: string) {
  return await reserveAttempt(limitKey("public-search", ipHash), searchWindowMs, 60)
    ? { allowed: true as const }
    : { allowed: false as const, retryAfter: searchWindowMs / 1000 };
}

export async function reserveAttempt(key: string, duration = windowMs, maxAttempts = 5, transaction?: Transaction) {
  async function reserve(tx: Transaction) {
    const now = new Date();
    if (!transaction && Math.random() < 0.01) {
      await tx.delete(authRateLimits).where(lt(authRateLimits.windowStart, new Date(+now - 86_400_000)));
    }
    await tx.insert(authRateLimits).values({ key, windowStart: now, attempts: 0 }).onConflictDoNothing();
    const [bucket] = await tx.select().from(authRateLimits).where(eq(authRateLimits.key, key)).for("update");
    if (bucket.lockedUntil && bucket.lockedUntil > now) return false;
    const fresh = +now - +bucket.windowStart >= duration;
    if (!fresh && bucket.attempts >= maxAttempts) return false;
    await tx.update(authRateLimits).set({
      windowStart: fresh ? now : bucket.windowStart,
      attempts: fresh ? 1 : bucket.attempts + 1,
      ...(bucket.lockedUntil ? { failures: 0, lockedUntil: null } : {}),
    }).where(eq(authRateLimits.key, key));
    return true;
  }
  return transaction ? reserve(transaction) : getDb().transaction(reserve);
}

export async function recordFailure(key: string) {
  const [bucket] = await getDb().update(authRateLimits).set({
    failures: sql`${authRateLimits.failures} + 1`,
    lockedUntil: sql`CASE WHEN ${authRateLimits.failures} = 9 THEN now() + interval '30 minutes' ELSE ${authRateLimits.lockedUntil} END`,
  }).where(eq(authRateLimits.key, key)).returning({ failures: authRateLimits.failures });
  const delay = Math.min(100 * (bucket?.failures ?? 1), 1000);
  await new Promise((resolve) => setTimeout(resolve, delay));
}
