import { randomUUID } from "node:crypto";
import { and, count, desc, eq, gt, inArray, isNotNull, isNull, ne, or, sql } from "drizzle-orm";
import nodemailer from "nodemailer";
import type { z } from "zod";
import { getDb } from "../../db/client";
import { auditLogs, authTokens, registrationRequests, sessions, userPermissions, users } from "../../db/schema";
import type { createUserInput, mutateUserInput } from "../../lib/auth-input";
import { permissionCodes, type Permission } from "../../lib/permissions";
import { digest, newToken } from "../auth/crypto";
import { AuthError, conflict, forbidden } from "../auth/errors";
import { dummyAccountsEnabled, requirePermission, type Actor } from "../auth/session";
import { audit, invalidateLinks, revokeAccess, securityTransaction, type RequestDetails, type Transaction } from "./security";

function publicUsers(db: ReturnType<typeof getDb>, superAdmin = false) {
  const approvedRegistration = db.select({ id: registrationRequests.id, role: registrationRequests.role })
    .from(registrationRequests)
    .where(and(eq(registrationRequests.userId, users.id), eq(registrationRequests.status, "approved")))
    .orderBy(desc(registrationRequests.reviewedAt), registrationRequests.id)
    .limit(1)
    .as("approved_registration");

  return db.select({
    id: users.id, email: users.email, name: users.name, isActive: users.isActive,
    isDummy: users.isDummy, requireTotp: users.requireTotp, sessionLimit: users.sessionLimit,
    verified: sql<boolean>`${users.passwordHash} is not null
      or ${users.emailVerified} or ${approvedRegistration.id} is not null`,
    registrationRole: approvedRegistration.role,
    telegramChatId: superAdmin ? users.telegramChatId : sql<string | null>`null`,
    phoneNumber: users.phoneNumber, phoneNumberVerified: users.phoneNumberVerified,
    isSuperAdmin: users.isSuperAdmin, totpEnabled: users.totpEnabled, lastLoginAt: users.lastLoginAt,
  }).from(users).leftJoinLateral(approvedRegistration, sql`true`);
}

export async function listUsers(actor: Actor) {
  const db = getDb();
  const list = await publicUsers(db, actor.isSuperAdmin)
    .where(dummyAccountsEnabled ? undefined : eq(users.isDummy, false)).orderBy(users.name, users.id);
  const invitations = await db.select({ userId: authTokens.userId, expiresAt: authTokens.expiresAt })
    .from(authTokens).where(and(eq(authTokens.purpose, "invite"), isNull(authTokens.usedAt),
      gt(authTokens.expiresAt, sql`now()`))).orderBy(authTokens.expiresAt);
  const pending = new Map(invitations.map(({ userId, expiresAt }) => [userId, expiresAt]));
  const grants = await db.select({ userId: userPermissions.userId, code: userPermissions.permission }).from(userPermissions);
  const byUser = Map.groupBy(grants, ({ userId }) => userId);
  return list.map((user) => {
    const permissions = (byUser.get(user.id) ?? []).map(({ code }) => code);
    return {
      ...user, permissions,
      inviteExpiresAt: user.isActive && !user.verified && !user.phoneNumberVerified ? pending.get(user.id) ?? null : null,
      canEdit: actor.isSuperAdmin
        ? !(user.isSuperAdmin && user.id !== actor.id && user.email === process.env.SEED_ADMIN_EMAIL?.toLowerCase())
        : !user.isSuperAdmin && grantsAllowed(actor, permissions),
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
  const [account] = await publicUsers(getDb()).where(and(eq(users.id, userId),
    dummyAccountsEnabled ? undefined : eq(users.isDummy, false)));
  if (!account) throw new AuthError(404, { error: "USER_NOT_FOUND" });
  const log = await getDb().select({
    createdAt: auditLogs.createdAt, ipHash: auditLogs.ipHash,
    userAgent: sql<string | null>`${auditLogs.metadata}->>'userAgent'`,
  }).from(auditLogs).where(and(eq(auditLogs.actorId, userId), eq(auditLogs.action, "auth.login")))
    .orderBy(desc(auditLogs.createdAt)).limit(10);
  const activity = await getDb().select({
    id: sql<string>`${auditLogs.id}::text`, action: auditLogs.action, actor: users.name, createdAt: auditLogs.createdAt,
  }).from(auditLogs).leftJoin(users, eq(users.id, auditLogs.actorId)).where(and(
    eq(auditLogs.targetType, "user"), eq(auditLogs.targetId, userId), inArray(auditLogs.action, [
      "auth.login", "auth.logout", "auth.totp_enabled", "auth.invite_accepted", "auth.password_reset",
      "auth.sessions_replaced", "profile.revoke-session", "profile.disable-2fa", "profile.password",
      "user.invited", "user.invite_resent", "user.invite_cancelled", "user.role_changed",
      "user.permissions_changed", "user.suspended", "user.activated", "user.totp_reset",
      "user.reset-sessions", "user.password_reset_requested", "user.bootstrap_invited",
    ]),
  )).orderBy(desc(auditLogs.createdAt), desc(auditLogs.id)).limit(20);
  return { sessions: await listSessions(userId), log, activity };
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

export async function deliverAccountLink(
  link: { email: string; token: string; purpose: "invite" | "reset_password" | "registration" }, manual = false,
) {
  const registration = link.purpose === "registration";
  const url = new URL(registration ? "/register" : link.purpose === "invite" ? "/admin/invite" : "/admin/reset-password", process.env.APP_URL);
  url.searchParams.set(registration ? "invite" : "token", link.token);
  const smtp = process.env.SMTP_URL;
  const from = process.env.SMTP_FROM;
  if (!manual && smtp && from) {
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
        subject: link.purpose === "reset_password" ? "Reset kata sandi Blog Dashboard" : "Undangan Blog Dashboard",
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
  const dummy = "dummy" in data;
  const email = dummy ? `tester-${randomUUID()}@blog.test` : data.email;
  const superAdmin = !dummy && !!data.superAdmin;
  const invitation = await securityTransaction(async (tx) => {
    const actor = await requirePermission("user:manage", token, tx);
    if (dummy && !dummyAccountsEnabled) throw forbidden("user:manage");
    if (superAdmin && !actor.isSuperAdmin) throw forbidden("user:manage");
    const [application] = await tx.select({ status: registrationRequests.status }).from(registrationRequests)
      .where(eq(registrationRequests.email, email));
    if (application && application.status !== "approved") throw conflict("REGISTRATION_REVIEW_REQUIRED");
    const [user] = await tx.insert(users).values({
      name: data.name, email, isDummy: dummy, isSuperAdmin: superAdmin, requireTotp: data.requireTotp,
      sessionLimit: data.sessionLimit,
    }).onConflictDoNothing({ target: users.email }).returning({ id: users.id });
    if (!user) throw conflict("EMAIL_EXISTS");
    await replacePermissions(tx, actor, user.id, data.permissions, details);
    await audit(tx, dummy ? "user.dummy_created" : "user.invited", details, actor.id, user.id, { superAdmin });
    return issueLink(tx, user.id, email, "invite");
  });
  return deliverAccountLink(invitation, dummy);
}

export async function mutateUser(
  token: string | undefined, userId: string, data: z.infer<typeof mutateUserInput>, details: RequestDetails,
) {
  const link = await securityTransaction(async (tx) => {
    const actor = await requirePermission("user:manage", token, tx);
    const [target] = await tx.select().from(users).where(eq(users.id, userId));
    if (!target || !dummyAccountsEnabled && target.isDummy) throw new AuthError(404, { error: "USER_NOT_FOUND" });
    const primary = target.isSuperAdmin && target.email.toLowerCase() === process.env.SEED_ADMIN_EMAIL?.toLowerCase();
    if (primary && actor.id !== userId) throw forbidden("user:manage");

    if (actor.id === userId && (data.action === "delete-account" || data.action === "delete-dummy" ||
        (data.action === "update" && (data.permissions !== undefined || (!target.isSuperAdmin && data.active === false))))) {
      throw conflict("USE_PROFILE");
    }

    if (!actor.isSuperAdmin) {
      const grants = await tx.select({ code: userPermissions.permission })
        .from(userPermissions).where(eq(userPermissions.userId, userId));
      if (target.isSuperAdmin || !grantsAllowed(actor, grants.map(({ code }) => code))) throw forbidden("user:manage");
    }

    if (data.action === "simulate-dummy") {
      if (!target.isDummy) throw conflict("USER_NOT_DUMMY");
      const rows = await tx.select({ code: userPermissions.permission }).from(userPermissions).where(eq(userPermissions.userId, userId));
      const codes = new Set(rows.map(({ code }) => code));
      await audit(tx, "user.dummy_simulated", details, actor.id, userId);
      return { simulation: Object.fromEntries(permissionCodes.map((code) => [code, codes.has(code) ||
        (["feedback:manage", "ads:manage", "scheduler:manage"].includes(code) && codes.has("settings:manage"))])),
        active: target.isActive, verified: target.passwordHash !== null };
    }
    if (data.action === "delete-dummy") {
      if (!target.isDummy) throw conflict("USER_NOT_DUMMY");
      await audit(tx, "user.dummy_deleted", details, actor.id, userId, { email: target.email });
      await tx.delete(users).where(eq(users.id, userId));
      return;
    }
    if (data.action === "update") {
      if (data.superAdmin !== undefined && !actor.isSuperAdmin) throw forbidden("user:manage");
      const phoneChanged = data.authPhone !== undefined && data.authPhone !== target.phoneNumber;
      const telegramChanged = data.telegramChatId !== undefined && data.telegramChatId !== target.telegramChatId;
      if (telegramChanged) {
        if (!actor.isSuperAdmin || target.isDummy || (target.isSuperAdmin && target.id !== actor.id)) throw forbidden("user:manage");
        if (data.telegramChatId && await tx.$count(users, eq(users.telegramChatId, data.telegramChatId))) throw conflict("TELEGRAM_ALREADY_LINKED");
      }
      if (phoneChanged) {
        if (!actor.isSuperAdmin || target.isDummy) throw forbidden("user:manage");
        if (data.authPhone) {
          const [used] = await tx.select({ id: users.id }).from(users).where(eq(users.phoneNumber, data.authPhone));
          if (used) throw conflict("REGISTRATION_EXISTS");
        }
      }
      const active = data.active ?? target.isActive;
      const superAdmin = data.superAdmin ?? target.isSuperAdmin;
      const requireTotp = data.requireTotp ?? target.requireTotp;
      const sessionLimit = data.sessionLimit === undefined ? target.sessionLimit : data.sessionLimit;
      if (target.isDummy && superAdmin) throw conflict("DUMMY_SUPER_ADMIN");
      if (target.isSuperAdmin && (!active || !superAdmin)) {
        if (target.isActive) {
          const [others] = await tx.select({ count: count() }).from(users)
            .where(and(
              eq(users.isActive, true), eq(users.isSuperAdmin, true), eq(users.totpEnabled, true),
              or(isNotNull(users.passwordHash), eq(users.emailVerified, true)), ne(users.id, userId),
            ));
          if (!others.count) throw conflict("LAST_SUPER_ADMIN");
        }
        if (actor.id === userId) throw conflict("SUPER_ADMIN_SELF");
      }
      if (actor.id === userId && requireTotp && !target.totpEnabled) throw conflict("USE_PROFILE");
      await tx.update(users).set({ name: data.name ?? target.name, isActive: active, isSuperAdmin: superAdmin, requireTotp, sessionLimit,
        ...(phoneChanged ? { phoneNumber: data.authPhone, phoneNumberVerified: false } : {}),
        ...(telegramChanged ? { telegramChatId: data.telegramChatId } : {}) })
        .where(eq(users.id, userId));
      if (phoneChanged || telegramChanged || !active || superAdmin !== target.isSuperAdmin || requireTotp !== target.requireTotp ||
        sessionLimit !== target.sessionLimit) await revokeAccess(tx, userId);
      if (!active) await invalidateLinks(tx, userId);
      if (data.permissions) await replacePermissions(tx, actor, userId, data.permissions, details);
      if (active !== target.isActive) await audit(tx, active ? "user.activated" : "user.suspended", details, actor.id, userId);
      if (superAdmin !== target.isSuperAdmin) await audit(tx, "user.role_changed", details, actor.id, userId, { superAdmin });
      await audit(tx, "user.updated", details, actor.id, userId, { active, superAdmin, requireTotp, sessionLimit });
      return;
    }

    if (actor.id === userId) throw conflict("USE_PROFILE");
    if (data.action === "reset-sessions" || data.action === "delete-account") {
      if (!actor.isSuperAdmin || target.isSuperAdmin) throw forbidden("user:manage");
      await revokeAccess(tx, userId);
      await audit(tx, `user.${data.action}`, details, actor.id, userId);
      if (data.action === "delete-account") await tx.delete(users).where(eq(users.id, userId));
      return;
    }
    if (data.action === "reset-2fa") {
      await tx.update(users).set({ totpEnabled: false, totpSecret: null, totpLastStep: null, recoveryHashes: [] }).where(eq(users.id, userId));
      await revokeAccess(tx, userId);
      await audit(tx, "user.totp_reset", details, actor.id, userId);
      return;
    }

    if (data.action === "cancel-invite" || data.action === "resend-invite") {
      if (!target.isActive || target.passwordHash || target.emailVerified || target.phoneNumberVerified) {
        throw conflict("INVITE_NOT_PENDING");
      }
      if (data.action === "cancel-invite") {
        const cancelled = await tx.update(authTokens).set({ usedAt: sql`now()` }).where(and(
          eq(authTokens.userId, userId), eq(authTokens.purpose, "invite"), isNull(authTokens.usedAt),
        )).returning({ userId: authTokens.userId });
        if (!cancelled.length) throw conflict("INVITE_NOT_PENDING");
        await audit(tx, "user.invite_cancelled", details, actor.id, userId);
        return;
      }
      await revokeAccess(tx, userId);
      await audit(tx, "user.invite_resent", details, actor.id, userId);
      return { ...await issueLink(tx, userId, target.email, "invite"), manual: target.isDummy };
    }

    if (!target.isActive) throw conflict("USER_INACTIVE");
    await revokeAccess(tx, userId);
    await audit(tx, target.passwordHash ? "user.password_reset_requested" : "user.invite_resent", details, actor.id, userId);
    return { ...await issueLink(tx, userId, target.email, target.passwordHash ? "reset_password" : "invite"), manual: target.isDummy };
  });
  if (link && "simulation" in link) return link;
  return link ? deliverAccountLink(link, link.manual) : { ok: true };
}
