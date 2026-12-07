import { and, count, desc, eq, gt, ne, sql } from "drizzle-orm";
import nodemailer from "nodemailer";
import type { z } from "zod";
import { getDb } from "../../db/client";
import { auditLogs, authTokens, sessions, userPermissions, users } from "../../db/schema";
import type { createUserInput, mutateUserInput } from "../../lib/auth-input";
import type { Permission } from "../../lib/permissions";
import { digest, newToken } from "../auth/crypto";
import { AuthError, conflict, forbidden } from "../auth/errors";
import { requirePermission, type Actor } from "../auth/session";
import { audit, invalidateLinks, revokeAccess, securityTransaction, type RequestDetails, type Transaction } from "./security";

const publicUser = {
  id: users.id, email: users.email, name: users.name, isActive: users.isActive,
  isSuperAdmin: users.isSuperAdmin, totpEnabled: users.totpEnabled, lastLoginAt: users.lastLoginAt,
};

export async function listUsers(actor: Actor) {
  const db = getDb();
  const list = await db.select(publicUser).from(users).orderBy(users.name, users.id);
  const grants = await db.select({ userId: userPermissions.userId, code: userPermissions.permission }).from(userPermissions);
  return list.map((user) => {
    const permissions = grants.filter((grant) => grant.userId === user.id).map(({ code }) => code);
    return {
      ...user, permissions,
      canEdit: actor.isSuperAdmin || (!user.isSuperAdmin && grantsAllowed(actor, permissions)),
    };
  });
}

export async function listSessions(userId: string) {
  return getDb().select({
    id: sessions.publicId, ipHash: sessions.ipHash, userAgent: sessions.userAgent,
    createdAt: sessions.createdAt, expiresAt: sessions.expiresAt,
  }).from(sessions).where(and(
    eq(sessions.userId, userId), gt(sessions.expiresAt, sql`now()`),
    gt(sessions.createdAt, sql`now() - interval '30 days'`),
  )).orderBy(desc(sessions.createdAt));
}

export async function userDetails(userId: string) {
  const [account] = await getDb().select(publicUser).from(users).where(eq(users.id, userId));
  if (!account) throw new AuthError(404, { error: "USER_NOT_FOUND" });
  const log = await getDb().select({
    createdAt: auditLogs.createdAt, ipHash: auditLogs.ipHash,
    userAgent: sql<string | null>`${auditLogs.metadata}->>'userAgent'`,
  }).from(auditLogs).where(and(eq(auditLogs.actorId, userId), eq(auditLogs.action, "auth.login")))
    .orderBy(desc(auditLogs.createdAt)).limit(10);
  return { sessions: await listSessions(userId), log };
}

function grantsAllowed(actor: Actor, grants: string[]) {
  return grants.every((code) => code !== "user:manage" && actor.permissions.includes(code));
}

async function replacePermissions(tx: Transaction, actor: Actor, userId: string, grants: Permission[], details: RequestDetails) {
  if (!actor.isSuperAdmin && !grantsAllowed(actor, grants)) throw forbidden("user:manage");
  await tx.delete(userPermissions).where(eq(userPermissions.userId, userId));
  if (grants.length) {
    await tx.insert(userPermissions).values(grants.map((code) => ({ userId, permission: code, grantedBy: actor.id })));
  }
  await audit(tx, "user.permissions_changed", details, actor.id, userId, { grants });
}

async function issueLink(tx: Transaction, userId: string, email: string, purpose: "invite" | "reset_password") {
  const token = newToken();
  await invalidateLinks(tx, userId);
  await tx.insert(authTokens).values({
    tokenHash: digest(token), userId, purpose,
    expiresAt: purpose === "invite" ? sql`now() + interval '72 hours'` : sql`now() + interval '1 hour'`,
  });
  return { email, token, purpose };
}

async function deliver(link: Awaited<ReturnType<typeof issueLink>>) {
  const url = new URL(link.purpose === "invite" ? "/admin/invite" : "/admin/reset-password", process.env.APP_URL);
  url.searchParams.set("token", link.token);
  const smtp = process.env.SMTP_URL;
  const from = process.env.SMTP_FROM;
  if (smtp && from) {
    try {
      const server = new URL(smtp);
      const secure = server.protocol === "smtps:";
      if (!secure && server.protocol !== "smtp:") throw new Error("Invalid SMTP_URL");
      const transport = nodemailer.createTransport({
        host: server.hostname, port: Number(server.port || (secure ? 465 : 587)), secure,
        requireTLS: !secure,
        auth: server.username ? {
          user: decodeURIComponent(server.username), pass: decodeURIComponent(server.password),
        } : undefined,
        connectionTimeout: 5000, socketTimeout: 5000, greetingTimeout: 5000,
      });
      await transport.sendMail({
        from, to: link.email,
        subject: link.purpose === "invite" ? "Undangan Blog Dashboard" : "Reset kata sandi Blog Dashboard",
        text: url.href,
      });
      return { delivery: "email" };
    } catch {
      console.error("Pengiriman tautan akun gagal. Tautan disediakan di UI admin.");
    }
  }
  return { delivery: "manual", link: url.href };
}

export async function inviteUser(token: string | undefined, data: z.infer<typeof createUserInput>, details: RequestDetails) {
  const invitation = await securityTransaction(async (tx) => {
    const actor = await requirePermission("user:manage", token, tx);
    const [user] = await tx.insert(users).values({ name: data.name, email: data.email })
      .onConflictDoNothing({ target: users.email }).returning({ id: users.id });
    if (!user) throw conflict("EMAIL_EXISTS");
    await replacePermissions(tx, actor, user.id, data.permissions, details);
    await audit(tx, "user.invited", details, actor.id, user.id);
    return issueLink(tx, user.id, data.email, "invite");
  });
  return deliver(invitation);
}

export async function mutateUser(
  token: string | undefined, userId: string, data: z.infer<typeof mutateUserInput>, details: RequestDetails,
) {
  const link = await securityTransaction(async (tx) => {
    const actor = await requirePermission("user:manage", token, tx);
    const [target] = await tx.select().from(users).where(eq(users.id, userId));
    if (!target) throw new AuthError(404, { error: "USER_NOT_FOUND" });

    if (!actor.isSuperAdmin) {
      const grants = await tx.select({ code: userPermissions.permission })
        .from(userPermissions).where(eq(userPermissions.userId, userId));
      if (target.isSuperAdmin || !grantsAllowed(actor, grants.map(({ code }) => code))) throw forbidden("user:manage");
    }

    if (data.action === "update") {
      if (data.superAdmin !== undefined && !actor.isSuperAdmin) throw forbidden("user:manage");
      const active = data.active ?? target.isActive;
      const superAdmin = data.superAdmin ?? target.isSuperAdmin;
      if (target.isSuperAdmin && (!active || !superAdmin)) {
        if (actor.id === userId) throw conflict("SUPER_ADMIN_SELF");
        if (target.isActive) {
          const [others] = await tx.select({ count: count() }).from(users)
            .where(and(eq(users.isActive, true), eq(users.isSuperAdmin, true), ne(users.id, userId)));
          if (!others.count) throw conflict("LAST_SUPER_ADMIN");
        }
      }
      await tx.update(users).set({ name: data.name ?? target.name, isActive: active, isSuperAdmin: superAdmin })
        .where(eq(users.id, userId));
      if (!active || superAdmin !== target.isSuperAdmin) await revokeAccess(tx, userId);
      if (!active) await invalidateLinks(tx, userId);
      if (data.permissions) await replacePermissions(tx, actor, userId, data.permissions, details);
      await audit(tx, "user.updated", details, actor.id, userId, { active, superAdmin });
      return;
    }

    if (actor.id === userId) throw conflict("USE_PROFILE");
    if (data.action === "reset-2fa") {
      await tx.update(users).set({ totpEnabled: false, totpSecret: null, totpLastStep: null }).where(eq(users.id, userId));
      await revokeAccess(tx, userId);
      await audit(tx, "user.totp_reset", details, actor.id, userId);
      return;
    }

    if (!target.isActive) throw conflict("USER_INACTIVE");
    await revokeAccess(tx, userId);
    await audit(tx, "user.password_reset_requested", details, actor.id, userId);
    return issueLink(tx, userId, target.email, target.passwordHash ? "reset_password" : "invite");
  });
  return link ? deliver(link) : { ok: true };
}
