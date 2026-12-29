import { and, desc, eq, gt, inArray, or, sql } from "drizzle-orm";
import { getDb } from "../../db/client";
import { sessions, users, userPermissions } from "../../db/schema";
import { opaqueToken } from "../../lib/auth-input";
import type { Permission } from "../../lib/permissions";
import { readAuthPolicy, requiresAuthenticator } from "../services/auth-policy";
import { audit, type Database, type RequestDetails, type Transaction } from "../services/security";
import { digest, newToken } from "./crypto";
import { forbidden, unauthorized } from "./errors";

const cookieName = "__Host-riko-session";
const absoluteSeconds = 30 * 24 * 3600;
export const dummyAccountsEnabled = process.env.NODE_ENV !== "production";

export function sessionCookie(token = "") {
  return `${cookieName}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${token ? absoluteSeconds : 0}`;
}

export function readSessionCookie(headers: Headers) {
  const values = headers.get("cookie")?.split(";")
    .map((part) => part.trim()).filter((part) => part.startsWith(`${cookieName}=`)) ?? [];
  if (values.length !== 1) return;
  return opaqueToken.safeParse(values[0].slice(cookieName.length + 1)).data;
}

export async function getSession(token: string | undefined, db?: Database | Transaction) {
  if (!token) return;
  db ??= getDb();
  const hash = digest(token);
  const [result] = await db.select({
    id: users.id, email: users.email, name: users.name, isSuperAdmin: users.isSuperAdmin,
    totpEnabled: users.totpEnabled, requireTotp: users.requireTotp, sessionId: sessions.id, publicId: sessions.publicId,
  }).from(sessions).innerJoin(users, eq(users.id, sessions.userId)).where(and(
    eq(sessions.id, hash), gt(sessions.expiresAt, sql`now()`),
    gt(sessions.createdAt, sql`now() - interval '30 days'`),
    eq(users.isActive, true), or(and(eq(users.isSuperAdmin, false), eq(users.requireTotp, false)), eq(users.totpEnabled, true)),
    dummyAccountsEnabled ? undefined : eq(users.isDummy, false),
  ));
  if (!result || !result.totpEnabled && await requiresAuthenticator(db, result, (await readAuthPolicy(db)).policy)) return;

  const expiresAt = sql`least(now() + interval '7 days', ${sessions.createdAt} + interval '30 days')`;
  await db.update(sessions).set({ expiresAt }).where(and(
    eq(sessions.id, hash), gt(sessions.expiresAt, sql`now()`),
    sql`${sessions.expiresAt} < ${expiresAt} - interval '1 minute'`,
  ));
  const granted = await db.select({ code: userPermissions.permission }).from(userPermissions)
    .where(eq(userPermissions.userId, result.id));
  return { ...result, permissions: granted.map(({ code }) => code) };
}

export type Actor = NonNullable<Awaited<ReturnType<typeof getSession>>>;

export function hasPermission(actor: Actor, code: Permission) {
  return actor.isSuperAdmin || actor.permissions.includes(code);
}

export async function requireSession(token: string | undefined, db?: Transaction) {
  const actor = await getSession(token, db);
  if (!actor) throw unauthorized();
  return actor;
}

export async function requirePermission(code: Permission, token: string | undefined, db?: Transaction) {
  const actor = await requireSession(token, db);
  if (!hasPermission(actor, code)) throw forbidden(code);
  return actor;
}

export function hasManagementPermission(actor: Actor, code: "scheduler:manage" | "ads:manage" | "feedback:manage") {
  return hasPermission(actor, code) || hasPermission(actor, "settings:manage");
}

export async function requireManagementPermission(code: "scheduler:manage" | "ads:manage", token: string | undefined, db?: Transaction) {
  const actor = await requireSession(token, db);
  if (!hasManagementPermission(actor, code)) throw forbidden("settings:manage");
  return actor;
}

export async function issueSession(tx: Transaction, userId: string, previous: string | undefined, details: RequestDetails) {
  const replaced = previous ? await tx.delete(sessions).where(eq(sessions.id, digest(previous)))
    .returning({ userId: sessions.userId }) : [];
  if (replaced[0]) await audit(tx, "auth.sessions_replaced", details, userId, replaced[0].userId, { count: 1 });
  const token = newToken();
  await tx.insert(sessions).values({
    id: digest(token), userId, ...details, expiresAt: sql`now() + interval '7 days'`,
  });
  const [policy] = await tx.select({ limit: users.sessionLimit }).from(users).where(eq(users.id, userId));
  if (policy?.limit) {
    const excess = tx.select({ id: sessions.id }).from(sessions).where(eq(sessions.userId, userId))
      .orderBy(desc(sql`${sessions.id} = ${digest(token)}`), desc(sessions.createdAt), desc(sessions.id)).offset(policy.limit);
    const closed = await tx.delete(sessions).where(inArray(sessions.id, excess)).returning({ userId: sessions.userId });
    if (closed.length) await audit(tx, "auth.sessions_replaced", details, userId, userId, { count: closed.length });
  }
  await tx.update(users).set({ lastLoginAt: sql`now()` }).where(eq(users.id, userId));
  await audit(tx, "auth.login", details, userId);
  return token;
}
