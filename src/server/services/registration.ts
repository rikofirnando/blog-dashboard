import { and, desc, eq, gt, isNull, max, or, sql } from "drizzle-orm";
import type { z } from "zod";
import { getDb } from "@/db/client";
import { dashboardNotifications, registrationInvites, registrationRequests, siteSettings, userPermissions, users } from "@/db/schema";
import type { adminRegistrationInput, registrationInput } from "@/lib/modern-auth";
import { digest, hashPassword, newToken, privateDigest, sealTotp } from "../auth/crypto";
import { AuthError, conflict, forbidden } from "../auth/errors";
import { requireSession } from "../auth/session";
import { enqueue, jobNames } from "@/worker/queues";
import { policyKey, readAuthPolicy, verifyAuthChallenge } from "./auth-policy";
import { reserveAttempt } from "./rate-limit";
import { audit, securityTransaction, type RequestDetails } from "./security";
import { deliveryChannels } from "./submission-delivery";
import { deliverAccountLink } from "./user-admin";

const disposable = ["10minutemail.com", "dispostable.com", "getnada.com", "guerrillamail.com", "guerrillamail.net",
  "maildrop.cc", "mailinator.com", "moakt.com", "sharklasers.com", "tempmail.com", "tempmailo.com", "temp-mail.org",
  "throwawaymail.com", "trashmail.com", "yopmail.com", "mailnesia.com", "fakeinbox.com", "emailondeck.com", "burnermail.io"];
const matchesDomain = (domain: string, rule: string) => domain === rule || domain.endsWith("." + rule);
const deny = (error: string, status = 422) => new AuthError(status, { error });

export async function register(data: z.output<typeof registrationInput>, details: RequestDetails) {
  const deviceHash = privateDigest("registration-device:" + data.fingerprint);
  for (const identity of [details.ipHash, deviceHash]) {
    const scope = "register:" + identity;
    if (!await reserveAttempt(privateDigest(scope + ":day"), 86_400_000, 8) ||
        !await reserveAttempt(privateDigest(scope + ":cooldown"), 15_000, 1)) throw deny("REGISTRATION_LIMIT", 429);
  }
  if (data.website) throw deny("REGISTRATION_SPAM");
  const config = await readAuthPolicy();
  await verifyAuthChallenge(data.captcha, details, config, true);
  const domain = data.email.split("@")[1].toLowerCase();
  const passwordHash = await hashPassword(data.password);
  return securityTransaction(async (tx) => {
    const { policy } = await readAuthPolicy(tx);
    const inviteHash = data.invite ? digest(data.invite) : undefined;
    const claim = inviteHash ? and(eq(registrationInvites.tokenHash, inviteHash),
      eq(registrationInvites.email, data.email), gt(registrationInvites.expiresAt, sql`now()`), isNull(registrationInvites.usedAt)) : undefined;
    const invitation = claim ? (await tx.select().from(registrationInvites).where(claim))[0] : undefined;
    if (data.invite && !invitation) throw deny("INVALID_TOKEN");
    if (!policy.open && !invitation) throw deny("REGISTRATION_CLOSED");
    if (policy.disposable && [...disposable, ...policy.blockedDomains].some((rule) => matchesDomain(domain, rule))) throw deny("DISPOSABLE_EMAIL");
    if (policy.whitelist && !invitation && !policy.allowedEmails.includes(data.email) &&
        !policy.allowedDomains.some((rule) => matchesDomain(domain, rule))) throw deny("EMAIL_NOT_ALLOWED");

    const [existing] = await tx.select({ id: users.id }).from(users)
      .where(or(eq(users.email, data.email), eq(users.phoneNumber, data.phone))).limit(1);
    const [prior] = await tx.select({ id: registrationRequests.id }).from(registrationRequests).where(or(eq(registrationRequests.email, data.email),
      eq(registrationRequests.phone, data.phone))).limit(1);
    if (existing || prior) {
      await audit(tx, "registration.blocked", details, null, null, { reason: "REGISTRATION_EXISTS" });
      return { status: "pending" };
    }
    if (policy.uniqueDeviceIp) {
      const [duplicate] = await tx.select({ id: registrationRequests.id }).from(registrationRequests).where(or(
        eq(registrationRequests.deviceHash, deviceHash), eq(registrationRequests.ipHash, details.ipHash),
      )).limit(1);
      if (duplicate) {
        await audit(tx, "registration.blocked", details, null, null, { reason: "REGISTRATION_DEVICE_IP" });
        return { status: "pending" };
      }
    }
    const { firstName, lastName, email, phone, contribution, reason, telegramChatId } = data;
    const validation = [policy.captchaRequired && "CAPTCHA", invitation && "Undangan",
      policy.whitelist && !invitation && "Whitelist"].filter(Boolean).join(" · ") || "Form tervalidasi";
    const [row] = await tx.insert(registrationRequests).values({
      firstName, lastName, email, phone, contribution, reason, validation, deviceHash, ipHash: details.ipHash, passwordHash, telegramChatId,
    }).returning({ id: registrationRequests.id });
    if (claim) {
      await tx.update(registrationInvites).set({ usedAt: sql`now()` }).where(claim);
      await audit(tx, "registration.invite_used", details, null, row.id, {}, "registration");
    }
    await tx.insert(dashboardNotifications).values({
      kind: "registration", targetRef: row.id, title: "Permintaan pendaftaran blog", actorName: firstName + " " + lastName,
    });
    for (const channel of await deliveryChannels(tx)) {
      await enqueue(tx, jobNames.registrationNotify, { id: row.id, channel });
    }
    await audit(tx, "registration.submitted", details, null, row.id, { deviceHash }, "registration");
    return { status: "pending" };
  });
}

export async function recordRegistrationBlock(error: unknown, details: RequestDetails) {
  if (error instanceof AuthError) {
    await audit(getDb(), "registration.blocked", details, null, null, { reason: error.body.error });
  }
}

export async function registrationAdminData(token: string | undefined) {
  const actor = await requireSession(token);
  if (!actor.isSuperAdmin) throw forbidden("user:manage");
  const [requests, config, invitations] = await Promise.all([
    getDb().select({
      id: registrationRequests.id, userId: registrationRequests.userId, firstName: registrationRequests.firstName,
      lastName: registrationRequests.lastName, email: registrationRequests.email, phone: registrationRequests.phone,
      contribution: registrationRequests.contribution, reason: registrationRequests.reason, ipHash: registrationRequests.ipHash,
      deviceHash: registrationRequests.deviceHash, validation: registrationRequests.validation, status: registrationRequests.status,
      role: registrationRequests.role, reviewReason: registrationRequests.reviewReason, reviewedAt: registrationRequests.reviewedAt,
      createdAt: registrationRequests.createdAt, telegramChatId: registrationRequests.telegramChatId,
    }).from(registrationRequests).orderBy(desc(registrationRequests.createdAt)),
    readAuthPolicy(),
    getDb().select({ email: registrationInvites.email, expiresAt: max(registrationInvites.expiresAt) })
      .from(registrationInvites).where(and(isNull(registrationInvites.usedAt), gt(registrationInvites.expiresAt, sql`now()`)))
      .groupBy(registrationInvites.email).orderBy(desc(max(registrationInvites.expiresAt))),
  ]);
  return { requests, invitations, policy: config.policy, secretConfigured: !!config.secret };
}

export async function mutateRegistration(token: string | undefined, data: z.output<typeof adminRegistrationInput>, details: RequestDetails) {
  const result = await securityTransaction(async (tx) => {
    const actor = await requireSession(token, tx);
    if (!actor.isSuperAdmin) throw forbidden("user:manage");
    if (data.action === "policy") {
      const { secretKey, ...policy } = data.policy;
      const secret = secretKey ? sealTotp(secretKey, policyKey) : (await readAuthPolicy(tx)).secret;
      if (policy.captchaRequired && policy.provider === "turnstile" && (!policy.siteKey || !secret)) throw deny("TURNSTILE_CONFIG");
      const value = { ...policy, secret };
      await tx.insert(siteSettings).values({ key: policyKey, value, updatedBy: actor.id }).onConflictDoUpdate({
        target: siteSettings.key, set: { value, updatedBy: actor.id, updatedAt: new Date() },
      });
      await audit(tx, "registration.policy", details, actor.id, null);
      return { ok: true };
    }
    if ("email" in data) {
      const unused = and(eq(registrationInvites.email, data.email), isNull(registrationInvites.usedAt));
      if (data.action !== "invite") {
        const pending = await tx.$count(registrationInvites, and(unused, gt(registrationInvites.expiresAt, sql`now()`)));
        if (!pending) throw conflict("INVITE_NOT_PENDING");
      }
      await tx.update(registrationInvites).set({ usedAt: sql`now()` }).where(unused);
      if (data.action === "cancel-invite") {
        await audit(tx, "registration.invite_cancelled", details, actor.id, data.email, {}, "registration_invite");
        return { ok: true };
      }
      const token = newToken();
      await tx.insert(registrationInvites).values({
        tokenHash: digest(token), email: data.email, expiresAt: sql`now() + interval '7 days'`,
      });
      await audit(tx, data.action === "invite" ? "registration.invited" : "registration.invite_resent",
        details, actor.id, data.email, {}, "registration_invite");
      return { invitation: { token, email: data.email, purpose: "registration" as const }, manual: data.action === "invite" };
    }
    const [row] = await tx.select().from(registrationRequests).where(eq(registrationRequests.id, data.id));
    if (!row || row.status !== "pending") throw conflict("REGISTRATION_REVIEWED");
    const where = eq(registrationRequests.id, row.id);
    if (data.action === "reject") {
      await tx.update(registrationRequests).set({ status: "rejected", passwordHash: null, reviewReason: data.reason, reviewedAt: new Date() }).where(where);
      await audit(tx, "registration.rejected", details, actor.id, row.id, { reason: data.reason }, "registration");
      return { ok: true };
    }

    if (row.telegramChatId && await tx.$count(users, eq(users.telegramChatId, row.telegramChatId))) throw conflict("TELEGRAM_ALREADY_LINKED");
    const [created] = await tx.insert(users).values({
      name: row.firstName + " " + row.lastName, email: row.email, phoneNumber: row.phone, passwordHash: row.passwordHash, telegramChatId: row.telegramChatId,
    }).onConflictDoNothing().returning({ id: users.id });
    if (!created) throw conflict("REGISTRATION_EXISTS");
    const grants = [...new Set(data.permissions)];
    if (grants.length) await tx.insert(userPermissions).values(grants.map((permission) => ({
      userId: created.id, permission, grantedBy: actor.id,
    })));
    await tx.update(registrationRequests).set({ status: "approved", passwordHash: null, role: data.role, userId: created.id, reviewedAt: new Date() }).where(where);
    for (const channel of ["email", "whatsapp"]) {
      await enqueue(tx, jobNames.registrationNotify, { id: row.id, channel, approved: true });
    }
    await audit(tx, "registration.approved", details, actor.id, row.id, { grants, role: data.role }, "registration");
    return { ok: true };
  });
  return result.invitation ? deliverAccountLink(result.invitation, result.manual) : { ok: true };
}
