import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { randomBytes } from "node:crypto";
import { Secret, TOTP } from "otpauth";
import QRCode from "qrcode";
import { recoveryCode } from "@/lib/modern-auth";
import { verifyBetterAuthTotp } from "../auth/better-auth";
import { readAuthPolicy, requiresAuthenticator } from "./auth-policy";
import { getDb } from "../../db/client";
import { authChallenges, authRateLimits, authTokens, sessions, users } from "../../db/schema";
import { checkPassword, digest, hashPassword, newToken, openTotp, privateDigest, sealTotp } from "../auth/crypto";
import { AuthError } from "../auth/errors";
import { dummyAccountsEnabled, issueSession, requireSession } from "../auth/session";
import { audit, invalidateLinks, revokeAccess, securityTransaction, type RequestDetails, type Transaction } from "./security";
import { limitKey, recordFailure, reserveAttempt } from "./rate-limit";

type User = typeof users.$inferSelect;
export const invalidCredentials = () => new AuthError(401, { error: "INVALID_CREDENTIALS" });
const invalidCode = () => new AuthError(401, { error: "INVALID_TOTP" });
const invalidToken = () => new AuthError(400, { error: "INVALID_TOKEN" });
const canSignIn = (user: User | undefined): user is User => !!user?.isActive && (dummyAccountsEnabled || !user.isDummy);

export async function startChallenge(
  tx: Transaction, user: User, kind: "login" | "login_enroll" | "profile_enroll", sessionId?: string,
) {
  const challenge = newToken();
  const secret = kind === "login" ? undefined : new Secret({ size: 20 }).base32;
  const uri = secret && authenticator(user.email, secret).toString();
  await tx.delete(authChallenges).where(and(eq(authChallenges.userId, user.id), eq(authChallenges.kind, kind)));
  await tx.insert(authChallenges).values({
    tokenHash: digest(challenge), userId: user.id, kind, sessionId,
    pendingSecret: secret ? sealTotp(secret, user.id) : undefined,
    expiresAt: sql`now() + interval '5 minutes'`,
  });
  return {
    challenge,
    ...(uri ? { secret, uri, qr: await QRCode.toDataURL(uri, { width: 224, margin: 2 }) } : {}),
  };
}

export async function login(email: string, password: string, previous: string | undefined, details: RequestDetails) {
  const db = getDb();
  const key = limitKey("login", email, details.ipHash);
  if (!await reserveAttempt(limitKey("login-ip", details.ipHash), 15 * 60_000, 40) ||
      !await reserveAttempt(key) || !await reserveAttempt(limitKey("login-account", email), 15 * 60_000, 15)) {
    if (await reserveAttempt(limitKey("login-denial-audit", details.ipHash), 60_000, 1)) {
      await audit(db, "auth.login_denied", details, null, null, { reason: "rate_limit" });
    }
    throw new AuthError(429, { error: "INVALID_CREDENTIALS", retryAfter: 900 });
  }
  const [user] = await db.select().from(users).where(eq(users.email, email));
  const passwordMatches = await checkPassword(canSignIn(user) ? user.passwordHash : null, password);
  if (!passwordMatches || !canSignIn(user)) {
    await recordFailure(key);
    await audit(db, "auth.login_failed", details, user?.id ?? null);
    throw invalidCredentials();
  }
  const upgradedHash = user.passwordHash?.startsWith("$argon2id$") ? undefined : await hashPassword(password);

  return securityTransaction(async (tx) => {
    const [current] = await tx.select().from(users).where(eq(users.id, user.id));
    if (!canSignIn(current) || current.passwordHash !== user.passwordHash) throw invalidCredentials();
    if (upgradedHash) await tx.update(users).set({ passwordHash: upgradedHash }).where(eq(users.id, current.id));
    await tx.update(authRateLimits).set({ failures: 0, lockedUntil: null }).where(eq(authRateLimits.key, key));
    const { policy } = await readAuthPolicy(tx);
    if (!policy.password && !current.isSuperAdmin) throw new AuthError(403, { error: "AUTH_METHOD_DISABLED" });
    if (current.totpEnabled || await requiresAuthenticator(tx, current, policy)) {
      const kind = current.totpEnabled ? "login" : "login_enroll";
      const setup = await startChallenge(tx, current, kind);
      return { stage: kind === "login" ? "verify" as const : "enroll" as const, ...setup };
    }
    return { stage: "complete" as const, token: await issueSession(tx, user.id, previous, details) };
  });
}

function authenticator(email: string, secret: string) {
  return new TOTP({ issuer: "Blog Dashboard", label: email, secret, digits: 6, period: 30, algorithm: "SHA1" });
}

export function validTotpStep(user: User, sealed: string, code: string, enrolling: boolean) {
  if (!/^\d{6}$/.test(code)) return;
  const timestamp = Date.now();
  const offset = authenticator(user.email, openTotp(sealed, user.id)).validate({ token: code, timestamp, window: 1 });
  if (offset === null || offset > 0) return;
  const step = Math.floor(timestamp / 30_000) + offset;
  if (enrolling || step > (user.totpLastStep ?? -1)) return step;
}

const backupHash = (userId: string, code: string) => privateDigest("auth-recovery:" + userId + ":" + code);

export async function newRecoveryCodes(tx: Transaction, userId: string) {
  const codes = Array.from({ length: 8 }, () => {
    const value = randomBytes(8).toString("hex");
    return value.slice(0, 8) + "-" + value.slice(8);
  });
  await tx.update(users).set({ recoveryHashes: codes.map((code) => backupHash(userId, code)) }).where(eq(users.id, userId));
  return codes;
}

export async function consumeFactor(tx: Transaction, user: User, sealed: string, code: string, enrolling: boolean) {
  if (!enrolling && recoveryCode.safeParse(code).success) {
    const hash = backupHash(user.id, code);
    if (!user.recoveryHashes.includes(hash)) return false;
    await tx.update(users).set({ recoveryHashes: user.recoveryHashes.filter((value) => value !== hash) }).where(eq(users.id, user.id));
    return true;
  }
  const step = validTotpStep(user, sealed, code, enrolling);
  if (step === undefined || !await verifyBetterAuthTotp(tx, user.id, openTotp(sealed, user.id), code)) return false;
  await tx.update(users).set({ totpLastStep: step }).where(eq(users.id, user.id));
  return true;
}

export async function completeTotp(
  challenge: string, code: string, previous: string | undefined, details: RequestDetails, profile = false,
) {
  const tokenHash = digest(challenge);
  const [candidate] = await getDb().select({ userId: authChallenges.userId }).from(authChallenges)
    .where(and(eq(authChallenges.tokenHash, tokenHash), gt(authChallenges.expiresAt, sql`now()`)));
  if (!candidate || !await reserveAttempt(limitKey("totp", candidate.userId))) throw invalidCode();

  const result = await securityTransaction(async (tx) => {
    const [record] = await tx.select().from(authChallenges).where(and(
      eq(authChallenges.tokenHash, tokenHash), gt(authChallenges.expiresAt, sql`now()`),
    ));
    if (!record || (record.kind === "profile_enroll") !== profile) throw invalidCode();
    if (profile && (await requireSession(previous, tx)).sessionId !== record.sessionId) throw invalidCode();
    const [user] = await tx.select().from(users).where(eq(users.id, record.userId));
    if (!canSignIn(user)) throw invalidCode();
    const enrolling = record.kind !== "login";
    const sealed = enrolling ? record.pendingSecret : user.totpSecret;
    if (!sealed || user.totpEnabled === enrolling || !await consumeFactor(tx, user, sealed, code, enrolling)) {
      await audit(tx, "auth.totp_failed", details, user.id);
      return;
    }

    await tx.delete(authRateLimits).where(eq(authRateLimits.key, limitKey("totp", user.id)));
    await tx.delete(authChallenges).where(eq(authChallenges.tokenHash, tokenHash));
    let recoveryCodes: string[] | undefined;
    if (enrolling) {
      await tx.update(users).set({ totpSecret: sealed, totpEnabled: true }).where(eq(users.id, user.id));
      recoveryCodes = await newRecoveryCodes(tx, user.id);
      await revokeAccess(tx, user.id);
      await audit(tx, "auth.totp_enabled", details, user.id);
    }
    return { token: await issueSession(tx, user.id, previous, details), recoveryCodes };
  });
  if (!result) throw invalidCode();
  return result;
}

export async function redeemLink(token: string, password: string, purpose: "invite" | "reset_password", details: RequestDetails) {
  if (!await reserveAttempt(limitKey("redeem-" + purpose, details.ipHash), 15 * 60_000, 25)) {
    throw new AuthError(429, { error: "INVALID_TOKEN", retryAfter: 900 });
  }
  const hash = digest(token);
  const where = and(
    eq(authTokens.tokenHash, hash), eq(authTokens.purpose, purpose),
    isNull(authTokens.usedAt), gt(authTokens.expiresAt, sql`now()`),
  );
  const [valid] = await getDb().select({ id: authTokens.userId }).from(authTokens).where(where);
  if (!valid) throw invalidToken();
  const passwordHash = await hashPassword(password);

  await securityTransaction(async (tx) => {
    const [record] = await tx.select().from(authTokens).where(where);
    if (!record) throw invalidToken();
    const [user] = await tx.select().from(users).where(eq(users.id, record.userId));
    if (!canSignIn(user) || (purpose === "invite" && user.passwordHash)) throw invalidToken();
    await tx.update(users).set({ passwordHash, emailVerified: true }).where(eq(users.id, user.id));
    await invalidateLinks(tx, user.id);
    await revokeAccess(tx, user.id);
    await audit(tx, purpose === "invite" ? "auth.invite_accepted" : "auth.password_reset", details, user.id);
  });
}

export async function logout(token: string | undefined, details: RequestDetails) {
  if (!token) return;
  await securityTransaction(async (tx) => {
    const [closed] = await tx.delete(sessions).where(eq(sessions.id, digest(token))).returning({ userId: sessions.userId });
    if (closed) await audit(tx, "auth.logout", details, closed.userId);
  });
}
