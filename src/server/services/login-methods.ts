import { eq } from "drizzle-orm";
import type { z } from "zod";
import { getDb } from "@/db/client";
import { authRateLimits, users } from "@/db/schema";
import { factorCode, type authenticatorInput, type otpInput } from "@/lib/modern-auth";
import { AuthError } from "../auth/errors";
import { dummyAccountsEnabled, issueSession } from "../auth/session";
import { consumeFactor, invalidCredentials, startChallenge } from "./authentication";
import { readAuthPolicy, requiresAuthenticator, verifyAuthChallenge } from "./auth-policy";
import { limitKey, reserveAttempt } from "./rate-limit";
import { audit, securityTransaction, type RequestDetails } from "./security";
import { otpEvent, startOtp, verifyOtp } from "./otp";
import { otpDeliverySettings } from "./otp-settings";

export async function otpLogin(data: z.output<typeof otpInput>, previous: string | undefined, details: RequestDetails) {
  const [config, delivery] = await Promise.all([readAuthPolicy(), otpDeliverySettings()]);
  const channel = data.method === "emailOtp" ? "email" : data.method === "phoneOtp" ? "whatsapp" : "telegram";
  const enabled = data.method === "telegramOtp" ? delivery.configured.telegram : config.policy[data.method];
  if (!enabled) throw new AuthError(403, { error: "AUTH_METHOD_DISABLED" });
  await verifyAuthChallenge(data.captcha, details, config);

  const db = getDb();
  const find = data.method === "phoneOtp" ? eq(users.phoneNumber, data.phone) : eq(users.email, data.email);
  const [user] = await db.select({ id: users.id, isActive: users.isActive, isDummy: users.isDummy,
    emailVerified: users.emailVerified, telegramChatId: users.telegramChatId }).from(users).where(find);
  const eligible = user?.isActive && !user.isDummy && (channel === "email" || user.emailVerified) &&
    (channel !== "telegram" || !!user.telegramChatId);
  const target = data.method === "phoneOtp" ? data.phone : data.method === "emailOtp" ? data.email
    : eligible && user.telegramChatId ? user.telegramChatId : "unlinked:" + limitKey("otp-telegram", data.email);

  if (!data.code) {
    const result = await startOtp(channel, target, details, !!eligible && (delivery.sandbox || delivery.configured[channel]));
    if (!delivery.configured[channel] && !delivery.sandbox) {
      await db.transaction((tx) => otpEvent(tx, "unconfigured", channel, details));
      throw new AuthError(503, { error: "OTP_UNAVAILABLE", retryAfterSeconds: result.retryAfterSeconds });
    }
    return result;
  }

  if (!await reserveAttempt(limitKey("otp-ip-verify", details.ipHash), 15 * 60_000, 25)) {
    await audit(db, "auth.otp_failed", details, null, null, { channel, reason: "rate_limit" });
    throw invalidCredentials();
  }
  if (!await verifyOtp(channel, target, data.code, details, !!eligible) || !user) throw invalidCredentials();

  return securityTransaction(async (tx) => {
    const [current] = await tx.select().from(users).where(find);
    const { policy } = await readAuthPolicy(tx);
    if (!current?.isActive || current.isDummy || current.id !== user.id ||
        (data.method !== "telegramOtp" && !policy[data.method]) ||
        (channel !== "email" && !current.emailVerified) ||
        (channel === "telegram" && current.telegramChatId !== target)) throw invalidCredentials();
    if (channel === "email") await tx.update(users).set({ emailVerified: true }).where(eq(users.id, current.id));
    if (channel === "whatsapp") await tx.update(users).set({ phoneNumberVerified: true }).where(eq(users.id, current.id));
    if (current.totpEnabled || await requiresAuthenticator(tx, current, policy)) {
      const kind = current.totpEnabled ? "login" : "login_enroll";
      return { stage: current.totpEnabled ? "verify" as const : "enroll" as const, ...await startChallenge(tx, current, kind) };
    }
    return { stage: "complete" as const, token: await issueSession(tx, current.id, previous, details) };
  });
}

export async function directAuthenticator(data: z.output<typeof authenticatorInput>, previous: string | undefined, details: RequestDetails) {
  const config = await readAuthPolicy();
  if (!config.policy.authenticator) throw new AuthError(403, { error: "AUTH_METHOD_DISABLED" });
  await verifyAuthChallenge(data.captcha, details, config);
  const code = factorCode.safeParse(data.code).data;
  const find = data.identifier.includes("@") ? eq(users.email, data.identifier) : eq(users.phoneNumber, data.identifier);
  const [user] = await getDb().select().from(users).where(find);
  if (!await reserveAttempt(limitKey("totp-ip", details.ipHash), 15 * 60_000, 20) ||
      !await reserveAttempt(limitKey("totp", user?.id ?? data.identifier)) || !user || !code) throw invalidCredentials();

  const result = await securityTransaction(async (tx) => {
    const [current] = await tx.select().from(users).where(find);
    if (!current?.isActive || !dummyAccountsEnabled && current.isDummy || current.id !== user.id || !current.totpEnabled || !current.totpSecret ||
        await requiresAuthenticator(tx, current, (await readAuthPolicy(tx)).policy) ||
        !data.identifier.includes("@") && !current.phoneNumberVerified) return;
    if (!await consumeFactor(tx, current, current.totpSecret, code, false)) {
      await audit(tx, "auth.totp_failed", details, current.id);
      return;
    }
    await tx.delete(authRateLimits).where(eq(authRateLimits.key, limitKey("totp", current.id)));
    return issueSession(tx, current.id, previous, details);
  });
  if (!result) throw invalidCredentials();
  return result;
}
