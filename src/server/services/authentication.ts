import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { generateSecret, generateURI, verify } from "otplib";
import { getDb } from "../../db/client";
import { authChallenges, authRateLimits, authTokens, sessions, users } from "../../db/schema";
import { checkPassword, digest, hashPassword, newToken, openTotp, sealTotp } from "../auth/crypto";
import { AuthError } from "../auth/errors";
import { issueSession, requireSession } from "../auth/session";
import { audit, invalidateLinks, revokeAccess, securityTransaction, type RequestDetails, type Transaction } from "./security";
import { limitKey, recordFailure, reserveAttempt } from "./rate-limit";

type User = typeof users.$inferSelect;
export const invalidCredentials = () => new AuthError(401, { error: "INVALID_CREDENTIALS" });
const invalidCode = () => new AuthError(401, { error: "INVALID_TOTP" });
const invalidToken = () => new AuthError(400, { error: "INVALID_TOKEN" });

export async function startChallenge(
  tx: Transaction, user: User, kind: "login" | "login_enroll" | "profile_enroll", sessionId?: string,
) {
  const challenge = newToken();
  const secret = kind === "login" ? undefined : generateSecret();
  await tx.delete(authChallenges).where(and(eq(authChallenges.userId, user.id), eq(authChallenges.kind, kind)));
  await tx.insert(authChallenges).values({
    tokenHash: digest(challenge), userId: user.id, kind, sessionId,
    pendingSecret: secret ? sealTotp(secret, user.id) : undefined,
    expiresAt: sql`now() + interval '5 minutes'`,
  });
  return {
    challenge,
    ...(secret ? { secret, uri: generateURI({ issuer: "Blog Dashboard", label: user.email, secret }) } : {}),
  };
}

export async function login(email: string, password: string, previous: string | undefined, details: RequestDetails) {
  const db = getDb();
  const key = limitKey("login", email, details.ipHash);
  if (!await reserveAttempt(key)) {
    await audit(db, "auth.login_denied", details, null, null, { reason: "rate_limit" });
    throw new AuthError(429, { error: "INVALID_CREDENTIALS" });
  }
  const [user] = await db.select().from(users).where(eq(users.email, email));
  if (!await checkPassword(user?.passwordHash, password) || !user?.isActive) {
    await recordFailure(key);
    await audit(db, "auth.login_failed", details, user?.id ?? null);
    throw invalidCredentials();
  }

  return securityTransaction(async (tx) => {
    const [current] = await tx.select().from(users).where(eq(users.id, user.id));
    if (!current?.isActive || current.passwordHash !== user.passwordHash) throw invalidCredentials();
    await tx.update(authRateLimits).set({ failures: 0, lockedUntil: null }).where(eq(authRateLimits.key, key));
    if (current.totpEnabled || current.isSuperAdmin || current.requireTotp) {
      const kind = current.totpEnabled ? "login" : "login_enroll";
      const setup = await startChallenge(tx, current, kind);
      return { stage: kind === "login" ? "verify" as const : "enroll" as const, ...setup };
    }
    return { stage: "complete" as const, token: await issueSession(tx, user.id, previous, details) };
  });
}

export async function validTotpStep(user: User, sealed: string, code: string, enrolling: boolean) {
  const result = await verify({ secret: openTotp(sealed, user.id), token: code, epochTolerance: [30, 0] });
  if (!result.valid || !("timeStep" in result) || (!enrolling && result.timeStep <= (user.totpLastStep ?? -1))) return;
  return result.timeStep;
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
    if (!user?.isActive) throw invalidCode();
    const enrolling = record.kind !== "login";
    const sealed = enrolling ? record.pendingSecret : user.totpSecret;
    const step = sealed && user.totpEnabled !== enrolling
      ? await validTotpStep(user, sealed, code, enrolling)
      : undefined;
    if (step === undefined) {
      await audit(tx, "auth.totp_failed", details, user.id);
      return;
    }

    await tx.delete(authChallenges).where(eq(authChallenges.tokenHash, tokenHash));
    await tx.update(users).set({
      totpLastStep: step,
      ...(enrolling ? { totpSecret: sealed, totpEnabled: true } : {}),
    }).where(eq(users.id, user.id));
    if (enrolling) {
      await revokeAccess(tx, user.id);
      await audit(tx, "auth.totp_enabled", details, user.id);
    }
    return issueSession(tx, user.id, previous, details);
  });
  if (!result) throw invalidCode();
  return result;
}

export async function redeemLink(token: string, password: string, purpose: "invite" | "reset_password", details: RequestDetails) {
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
    if (!user?.isActive || (purpose === "invite" && user.passwordHash)) throw invalidToken();
    await tx.update(users).set({ passwordHash }).where(eq(users.id, user.id));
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
