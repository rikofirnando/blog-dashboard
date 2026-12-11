import { and, count, desc, eq, inArray, sql } from "drizzle-orm";
import type { z } from "zod";
import { getDb } from "@/db/client";
import { authRateLimits, dashboardNotifications, publicSubmissions, submissionReplies } from "@/db/schema";
import { jakartaDay } from "@/lib/public-engagement";
import { readAdPositions, type inboxInput, type publicSubmissionInput, type submissionKind } from "@/lib/public-submissions";
import { privateDigest } from "../auth/crypto";
import { AuthError, forbidden } from "../auth/errors";
import { hasManagementPermission, requireSession, type Actor } from "../auth/session";
import { enqueue, jobNames } from "@/worker/queues";
import { issueCommentChallenge, validateCommentChallenge, validateCommentProof } from "./comment-challenge";
import { publicIdentity } from "./public-visitor";
import { deliverSubmissionReply, deliveryChannels, manualSubmissionReply } from "./submission-delivery";
import { audit, type RequestDetails, type Transaction } from "./security";

type Kind = z.infer<typeof submissionKind>;
type Submission = z.infer<typeof publicSubmissionInput>;
export const submissionHref = (kind: Kind, id: string) =>
  (kind === "feedback" ? "/admin/feedback" : "/admin/ads") + "?focus=" + id + "#submission-" + id;
export const canManageFeedback = (actor: Actor) => hasManagementPermission(actor, "feedback:manage");

const challengeScope = (kind: Kind, fingerprint: string, ipHash: string) => [kind, fingerprint, ipHash].join(":");

export function issueSubmissionChallenge(request: Request, kind: Kind, fingerprint: string, session: string) {
  const { ipHash } = publicIdentity(request, fingerprint);
  return issueCommentChallenge(challengeScope(kind, fingerprint, ipHash), session);
}

async function reserveSubmission(tx: Transaction, keys: string[], token: string) {
  const singleUse = "submission-token:" + privateDigest(token);
  for (const key of [...keys, singleUse].sort()) {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${key}, 0))`);
  }
  const now = new Date();
  const day = jakartaDay(now);
  const nextDay = Date.parse(day + "T00:00:00+07:00") + 86_400_000;
  const limits = await tx.select().from(authRateLimits).where(inArray(authRateLimits.key, [...keys, singleUse]));
  if (limits.some((entry) => jakartaDay(entry.windowStart) === day && entry.attempts >= 3)) {
    throw new AuthError(429, { error: "DAILY_LIMIT", retryAfter: Math.ceil((nextDay - +now) / 1000),
      message: "Anda telah mencapai batas maksimal 3x pengiriman hari ini. Silakan coba lagi besok." });
  }
  const wait = Math.max(0, ...limits.map(({ lockedUntil }) => lockedUntil ? Math.ceil((+lockedUntil - +now) / 1000) : 0));
  if (wait) throw new AuthError(429, { error: "COOLDOWN", retryAfter: wait, message: `Harap tunggu ${wait} detik lagi sebelum mengirim kembali.` });

  if (limits.some((entry) => entry.key === singleUse)) throw new AuthError(422, { error: "CHALLENGE_USED" });

  let daily = false;
  for (const key of keys) {
    const previous = limits.find((entry) => entry.key === key);
    const values = { windowStart: now, attempts: previous && jakartaDay(previous.windowStart) === day ? previous.attempts + 1 : 1,
      lockedUntil: new Date(+now + 30_000) };
    daily ||= values.attempts === 3;
    await tx.insert(authRateLimits).values({ key, ...values }).onConflictDoUpdate({ target: authRateLimits.key, set: values });
  }
  await tx.insert(authRateLimits).values({ key: singleUse, windowStart: now, attempts: 1 });
  return { daily, retryAfter: daily ? Math.max(30, Math.ceil((nextDay - +now) / 1000)) : 30 };
}

export async function submitPublicRequest(request: Request, data: Submission, session: string | undefined) {
  const { ipHash, device } = publicIdentity(request, data.fingerprint);
  if (!session) throw new AuthError(422, { error: "COMMENT_CHALLENGE_EXPIRED" });
  validateCommentChallenge(data.challenge, challengeScope(data.kind, data.fingerprint, ipHash), session);
  validateCommentProof(data.challenge, data.proof);
  const keys = [`submission:device:${device}`, `submission:session:${privateDigest(session)}`, `submission:ip:${ipHash}`];
  return getDb().transaction(async (tx) => {
    const limit = await reserveSubmission(tx, keys, data.challenge);
    const positions = data.kind === "ad_request" ? readAdPositions(data.positions, data.category) : null;
    const [entry] = await tx.insert(publicSubmissions).values({
      kind: data.kind, name: data.name, email: data.email, category: data.kind === "feedback" ? data.category : positions![0], positions, body: data.body,
      phone: data.kind === "ad_request" ? data.phone : null,
    }).returning({ id: publicSubmissions.id });
    await tx.insert(dashboardNotifications).values({
      kind: data.kind, submissionId: entry.id, targetRef: entry.id, title: data.kind === "feedback" ? data.category : "Pengajuan kerja sama iklan",
      actorName: data.name,
    });
    for (const channel of await deliveryChannels(tx)) await enqueue(tx, jobNames.submissionNotify, { id: entry.id, channel });
    return { id: entry.id, ...limit };
  });
}

export async function inboxEntries(kind: Kind, page: number, focus?: string) {
  const db = getDb();
  const pageSize = 20;
  const byKind = eq(publicSubmissions.kind, kind);
  const [items, total, newCount] = await Promise.all([
    db.select().from(publicSubmissions).where(byKind)
      .orderBy(...(focus ? [sql`(${publicSubmissions.id} = ${focus}) desc`] : []), desc(publicSubmissions.createdAt), desc(publicSubmissions.id))
      .offset((page - 1) * pageSize).limit(pageSize),
    db.$count(publicSubmissions, byKind),
    unreadSubmissions(kind),
  ]);
  return { rows: items.map((entry) => ({ ...entry, createdAt: entry.createdAt.toISOString() })), newCount, pages: Math.ceil(total / pageSize) };
}

export async function unreadSubmissions(kind: Kind) {
  const [row] = await getDb().select({ total: count() }).from(publicSubmissions)
    .where(and(eq(publicSubmissions.kind, kind), eq(publicSubmissions.status, "new")));
  return row.total;
}

export async function manageSubmission(token: string | undefined, data: z.infer<typeof inboxInput>, details: RequestDetails) {
  const actor = await requireSession(token);
  const db = getDb();
  const [entry] = await db.select().from(publicSubmissions).where(eq(publicSubmissions.id, data.id));
  if (!entry) throw new AuthError(404, { error: "SUBMISSION_NOT_FOUND" });
  if (!(entry.kind === "feedback" ? canManageFeedback(actor) : hasManagementPermission(actor, "ads:manage"))) {
    throw forbidden(entry.kind === "feedback" ? "feedback:manage" : "ads:manage");
  }
  if (data.action === "status" && !(entry.kind === "feedback"
    ? ["new", "replied", "archived"] : ["new", "replied", "approved", "rejected"]).includes(data.status)) {
    throw new AuthError(422, { error: "INVALID_STATUS" });
  }
  if (data.action === "status") {
    await db.transaction(async (tx) => {
      await tx.update(publicSubmissions).set({ status: data.status }).where(eq(publicSubmissions.id, entry.id));
      await audit(tx, "submission.status", details, actor.id, entry.id, { kind: entry.kind, status: data.status }, "submission");
    });
    return { ok: true };
  }

  const replyId = and(eq(submissionReplies.id, data.replyId), eq(submissionReplies.submissionId, entry.id));
  async function markReplied(tx: Transaction, channel: "email" | "whatsapp") {
    await tx.update(publicSubmissions).set({ status: "replied" }).where(eq(publicSubmissions.id, entry.id));
    await audit(tx, "submission.reply", details, actor.id, entry.id, { kind: entry.kind, channel }, "submission");
  }
  if (data.action === "confirm-reply") {
    await db.transaction(async (tx) => {
      const [pending] = await tx.select().from(submissionReplies).where(replyId).for("update");
      if (!pending || pending.state === "sending") throw new AuthError(409, { error: "REPLY_UNAVAILABLE" });
      if (pending.state === "sent") return;
      await tx.update(submissionReplies).set({ state: "sent" }).where(replyId);
      await markReplied(tx, pending.channel);
    });
    return { delivery: "sent" };
  }

  if (data.channel === "whatsapp" && !entry.phone) throw new AuthError(422, { error: "PHONE_REQUIRED" });
  const messageHash = privateDigest("submission-reply:" + data.body);
  const [claimed] = await db.insert(submissionReplies).values({
    id: data.replyId, submissionId: entry.id, channel: data.channel, messageHash,
  }).onConflictDoNothing().returning({ id: submissionReplies.id });
  if (!claimed) {
    const [previous] = await db.select().from(submissionReplies).where(replyId);
    if (!previous || previous.channel !== data.channel || previous.messageHash !== messageHash || previous.state === "sending") {
      throw new AuthError(409, { error: "REPLY_UNAVAILABLE" });
    }
    return previous.state === "sent" ? { delivery: "sent" } : manualSubmissionReply(entry, data.channel, data.body);
  }
  const result = await deliverSubmissionReply(entry, data.channel, data.body);
  await db.transaction(async (tx) => {
    await tx.update(submissionReplies).set({ state: result.delivery }).where(replyId);
    if (result.delivery === "sent") await markReplied(tx, data.channel);
  });
  return result;
}
