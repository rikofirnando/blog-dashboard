import "server-only";
import { randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import { and, count, desc, eq, gt, isNull, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { auditLogs, dashboardNotifications, otpChallenges } from "@/db/schema";
import type { OtpChannel } from "@/lib/otp-input";
import { privateDigest } from "../auth/crypto";
import { AuthError } from "../auth/errors";
import { sendOtp } from "./otp-delivery";
import { limitKey, reserveAttempt } from "./rate-limit";
import { audit, type RequestDetails, type Transaction } from "./security";

const purpose = "login";
const minute = 60_000;
const deliveryEvents = ["auth.otp_sent", "auth.otp_resent"];
const codeHash = (channel: OtpChannel, target: string, id: string, code: string) =>
  privateDigest(JSON.stringify(["otp:v1", purpose, channel, target, id, code]));
const scope = (channel: OtpChannel, target: string) => and(eq(otpChallenges.purpose, purpose),
  eq(otpChallenges.channel, channel), eq(otpChallenges.target, target));
const lock = (tx: Transaction, key: string) => tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${key}, 0))`);
const rateLimited = (seconds: number) => new AuthError(429, { error: "AUTH_LIMIT", retryAfterSeconds: seconds, retryAfter: seconds });

export async function otpEvent(tx: Transaction, type: "locked" | "channel_error" | "unconfigured", channel: OtpChannel, details: RequestDetails) {
  await audit(tx, "auth.otp_" + type, details, null, null, { channel });
  if (await reserveAttempt(limitKey("otp-notice", channel), 15 * minute, 1, tx)) {
    await tx.insert(dashboardNotifications).values({
      kind: "security", rule: channel, title: type === "locked" ? "Percobaan verifikasi OTP terkunci" : "Pengiriman OTP bermasalah",
    });
  }
}

export async function startOtp(channel: OtpChannel, target: string, details: RequestDetails, deliverable: boolean) {
  const id = randomUUID();
  const code = randomInt(1_000_000).toString().padStart(6, "0");
  const db = getDb();
  await db.transaction(async (tx) => {
    await lock(tx, "otp:ip:" + details.ipHash);
    await lock(tx, "otp:target:" + target);
    const now = new Date();
    const hour = new Date(+now - 60 * minute);
    const targetScope = scope(channel, target);
    const [last] = await tx.select({ sent: otpChallenges.lastSentAt }).from(otpChallenges)
      .where(targetScope).orderBy(desc(otpChallenges.lastSentAt)).limit(1);
    const cooldown = last ? Math.ceil((+last.sent + minute - +now) / 1000) : 0;
    if (cooldown > 0) throw rateLimited(cooldown);
    const [[byTarget], [byIp]] = await Promise.all([
      tx.select({ total: count(), earliest: sql<Date>`min(${otpChallenges.lastSentAt})`.mapWith(otpChallenges.lastSentAt) })
        .from(otpChallenges).where(and(eq(otpChallenges.target, target), gt(otpChallenges.lastSentAt, hour))),
      tx.select({ total: count(), earliest: sql<Date>`min(${auditLogs.createdAt})`.mapWith(auditLogs.createdAt) })
        .from(auditLogs).where(and(eq(auditLogs.ipHash, details.ipHash), gt(auditLogs.createdAt, hour),
          sql`${auditLogs.action} in (${sql.join(deliveryEvents.map((event) => sql`${event}`), sql`, `)})`)),
    ]);
    const wait = Math.max(...[byTarget, byIp].map(({ total, earliest }) =>
      total >= 5 ? Math.max(1, Math.ceil((+earliest + 60 * minute - +now) / 1000)) : 0));
    if (wait > 0) throw rateLimited(wait);
    await tx.update(otpChallenges).set({ consumedAt: now }).where(and(targetScope, isNull(otpChallenges.consumedAt)));
    await tx.insert(otpChallenges).values({
      id, purpose, channel, target, consumedAt: deliverable ? null : now, codeHash: codeHash(channel, target, id, code), expiresAt: new Date(+now + 5 * minute), lastSentAt: now,
    });
    await audit(tx, last ? deliveryEvents[1] : deliveryEvents[0], details, null, id, { channel }, "otp");
  });

  const deliver = deliverable ? async () => {
    const result = await sendOtp({ channel, target, code, purpose });
    if (!result.ok) await db.transaction(async (tx) => {
      await tx.update(otpChallenges).set({ consumedAt: new Date() }).where(and(eq(otpChallenges.id, id), isNull(otpChallenges.consumedAt)));
      await otpEvent(tx, result.reason === "unconfigured" ? "unconfigured" : "channel_error", channel, details);
    });
  } : undefined;
  return { stage: "sent" as const, retryAfterSeconds: 60, deliver };
}

export async function verifyOtp(channel: OtpChannel, target: string, code: string, details: RequestDetails, eligible: boolean) {
  return getDb().transaction(async (tx) => {
    await lock(tx, "otp:target:" + target);
    const [challenge] = await tx.select().from(otpChallenges).where(scope(channel, target))
      .orderBy(desc(otpChallenges.lastSentAt)).limit(1).for("update");
    if (!challenge || challenge.consumedAt || challenge.expiresAt <= new Date() || challenge.attempts >= challenge.maxAttempts) {
      await audit(tx, "auth.otp_failed", details, null, challenge?.id, { channel }, "otp");
      return false;
    }
    const expected = Buffer.from(challenge.codeHash, "hex");
    const supplied = Buffer.from(codeHash(channel, target, challenge.id, code), "hex");
    const match = timingSafeEqual(expected, supplied) && eligible;
    const attempts = challenge.attempts + Number(!match);
    const locked = attempts >= challenge.maxAttempts;
    await tx.update(otpChallenges).set({ attempts, consumedAt: match || locked ? new Date() : null }).where(eq(otpChallenges.id, challenge.id));
    await audit(tx, match ? "auth.otp_verified" : "auth.otp_failed", details, null, challenge.id, { channel }, "otp");
    if (locked) await otpEvent(tx, "locked", channel, details);
    return match;
  });
}

// Channel-wide feedback keeps the public response independent of the recipient.
export async function recentOtpDeliveryIssue(channel: OtpChannel) {
  const [failure] = await getDb().select({ id: auditLogs.id }).from(auditLogs).where(and(
    eq(auditLogs.action, "auth.otp_channel_error"),
    gt(auditLogs.createdAt, new Date(Date.now() - 15 * minute)),
    sql`${auditLogs.metadata}->>'channel' = ${channel}`,
  )).limit(1);
  return { deliveryIssue: Boolean(failure) };
}
