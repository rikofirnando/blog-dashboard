import "server-only";
import { createHash } from "node:crypto";
import { and, desc, eq, gt, inArray, isNull, or, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../../db/client";
import { commentLikes, comments, dashboardNotifications, posts, siteSettings } from "../../db/schema";
import { getSession, requirePermission } from "../auth/session";
import { commentPreferences, defaultCommentSettings, type CommentSettings } from "../../lib/comment-settings";
import { moderationInput, type commentLikeInput, type moderationQuery, type publicCommentInput } from "../../lib/public-input";
import { enqueue, jobNames } from "../../worker/queues";
import { privateDigest } from "../auth/crypto";
import { AuthError, conflict } from "../auth/errors";
import { validateCommentChallenge, validateCommentProof } from "./comment-challenge";
import { commentLinks, isBlockedComment } from "./comment-filter";
import { invalidateComments } from "./public-invalidation";
import { publicPost } from "./public-blog";
import { limitKey, reserveAttempt } from "./rate-limit";
import { audit, securityTransaction, type Database, type RequestDetails, type Transaction } from "./security";

export async function commentSettings(db: Database | Transaction = getDb()) {
  const [row] = await db.select().from(siteSettings).where(eq(siteSettings.key, "comments"));
  const value = row?.value as Partial<CommentSettings> & { managedFilters?: true } | undefined;
  if (!value) return defaultCommentSettings;
  return commentPreferences.safeParse({
    ...defaultCommentSettings, ...value,
    words: value.managedFilters ? value.words : [...new Set([...defaultCommentSettings.words, ...(value.words ?? [])])],
    domains: value.managedFilters ? value.domains : [...new Set([...defaultCommentSettings.domains, ...(value.domains ?? [])])],
  }).data ?? defaultCommentSettings;
}
const missing = () => new AuthError(404, { error: "COMMENT_NOT_FOUND" });
const limited = () => new AuthError(429, { error: "COMMENT_RATE_LIMIT" });
const declined = () => new AuthError(422, { error: "COMMENT_CONTENT_REJECTED" });
type Comment = z.infer<typeof publicCommentInput>;
const storedReplyDepth = 5;
const hour = 60 * 60_000;

export async function verifyTurnstile(response: string) {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) throw new AuthError(503, { error: "TURNSTILE_UNAVAILABLE" });
  const result = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST", body: new URLSearchParams({ secret, response }), signal: AbortSignal.timeout(5000), redirect: "error",
  }).then(async (res) => res.ok ? res.json() : null).catch(() => null);
  const hostname = new URL(process.env.APP_URL!).hostname;
  if (!result?.success || result.hostname !== hostname || result.action !== "comment") {
    throw new AuthError(422, { error: "TURNSTILE_FAILED" });
  }
}

async function commentingPost(db: Database | Transaction, permalink: string) {
  const [post] = await db.select({ id: posts.id, title: posts.title, mode: posts.commentMode, publishedAt: posts.publishedAt }).from(posts)
    .where(and(publicPost, eq(posts.permalink, permalink)));
  if (!post || post.mode === "disallow_hide") throw missing();
  return post;
}

function commentsOpen(post: Awaited<ReturnType<typeof commentingPost>>, settings: CommentSettings) {
  return post.mode === "allow" && settings.mode !== "closed" && (!settings.closeAfterDays || !post.publishedAt ||
    Date.now() - +post.publishedAt < settings.closeAfterDays * 24 * hour);
}

export async function publicCommentSettings(permalink: string) {
  const [post, settings] = await Promise.all([commentingPost(getDb(), permalink), commentSettings()]);
  const { cooldownSeconds, requireEmail, allowAnonymous, nestedReplies, maxDepth, minLength, maxLength, antiBot } = settings;
  return { open: commentsOpen(post, settings), cooldownSeconds, requireEmail, allowAnonymous, maxDepth: nestedReplies ? maxDepth : 0,
    minLength, maxLength, antiBot };
}

export async function readComments(permalink: string, visitor?: string) {
  const db = getDb();
  const post = await commentingPost(db, permalink);
  const approved = and(eq(comments.postId, post.id), eq(comments.status, "approved"));
  const voter = visitor ? privateDigest("comment-like:" + visitor) : "";
  const fields = { id: comments.id, name: comments.authorName, website: comments.authorUrl, body: comments.body,
    parentId: comments.parentId, createdAt: comments.createdAt, writer: comments.userId,
    anonymous: sql<boolean>`${comments.authorEmail} IS NULL AND ${comments.authorName} = 'Anonim'`,
    likes: sql<number>`(select count(*)::int from ${commentLikes} where ${commentLikes.commentId} = ${comments.id})`,
    liked: sql<boolean>`exists (select 1 from ${commentLikes} where ${commentLikes.commentId} = ${comments.id} and ${commentLikes.visitor} = ${voter})`,
  };
  const rows = await db.select(fields).from(comments).where(approved)
    .orderBy(desc(comments.createdAt), desc(comments.id)).limit(500);
  const byId = new Map(rows.map((row) => [row.id, row]));
  let level = rows;
  for (let depth = 0; depth < storedReplyDepth; depth++) {
    const missingIds = [...new Set(level.flatMap(({ parentId }) => parentId && !byId.has(parentId) ? [parentId] : []))];
    if (!missingIds.length) break;
    level = await db.select(fields).from(comments).where(and(approved, inArray(comments.id, missingIds)));
    for (const row of level) byId.set(row.id, row);
  }
  function visible(row: (typeof rows)[number], depth = 0): boolean {
    if (!row.parentId) return true;
    const parent = byId.get(row.parentId);
    return depth < storedReplyDepth && !!parent && visible(parent, depth + 1);
  }
  return [...byId.values()].filter((row) => visible(row))
    .sort((a, b) => +a.createdAt - +b.createdAt || a.id.localeCompare(b.id))
    .map(({ writer, ...row }) => ({ ...row, writer: !!writer }));
}

async function approvedThread(tx: Transaction, postId: string, id: string, maxDepth: number) {
  let current: string | null = id;
  for (let depth = 0; current && depth <= maxDepth; depth++) {
    const [row]: { parentId: string | null }[] = await tx.select({ parentId: comments.parentId }).from(comments)
      .where(and(eq(comments.id, current), eq(comments.postId, postId), eq(comments.status, "approved")));
    if (!row) throw missing();
    current = row.parentId;
  }
  if (current) throw missing();
}

export async function likeComment(data: z.infer<typeof commentLikeInput>, details: RequestDetails, visitor?: string) {
  if (!visitor) throw new AuthError(422, { error: "COMMENT_CHALLENGE_EXPIRED" });
  if (!await reserveAttempt(limitKey("comment-reaction-ip", details.ipHash), hour, 240) ||
    !await reserveAttempt(limitKey("comment-reaction", visitor), hour, 120)) throw limited();
  return securityTransaction(async (tx) => {
    const post = await commentingPost(tx, data.post);
    await approvedThread(tx, post.id, data.id, storedReplyDepth);
    const voter = privateDigest("comment-like:" + visitor);
    if (data.liked) await tx.insert(commentLikes).values({ commentId: data.id, visitor: voter }).onConflictDoNothing();
    else await tx.delete(commentLikes).where(and(eq(commentLikes.commentId, data.id), eq(commentLikes.visitor, voter)));
    const [row] = await tx.select({ likes: sql<number>`count(*)::int` }).from(commentLikes).where(eq(commentLikes.commentId, data.id));
    return { liked: data.liked, likes: row.likes };
  });
}

function normalizedBody(body: string) {
  return body.normalize("NFKC").toLowerCase().replace(/[\s\p{Cf}]+/gu, " ").trim();
}

export async function submitComment(data: Comment, details: RequestDetails, visitor: string | undefined,
  verify = verifyTurnstile, token?: string) {
  if (!await reserveAttempt(limitKey("comment-attempt", details.ipHash), hour, 100)) throw limited();
  const preflight = await commentSettings();
  if (preflight.antiBot && data.company) return "received";
  validateCommentChallenge(data.challenge, data.post, visitor, preflight.antiBot);
  const anonymous = data.anonymous || !data.name;
  const name = anonymous ? "Anonim" : data.name;
  const email = anonymous ? null : data.email || null;
  if (preflight.antiBot) {
    if (process.env.TURNSTILE_SITE_KEY && process.env.TURNSTILE_SECRET_KEY) await verify(data.turnstile ?? "");
    else validateCommentProof(data.challenge, data.proof);
  }

  const result = await securityTransaction(async (tx) => {
    const post = await commentingPost(tx, data.post);
    const settings = await commentSettings(tx);
    if (settings.antiBot && !preflight.antiBot) throw new AuthError(422, { error: "COMMENT_CHALLENGE_EXPIRED" });
    if (!commentsOpen(post, settings)) throw conflict("COMMENTS_CLOSED");
    if (settings.requireEmail && !data.email) throw new AuthError(422, { error: "COMMENT_EMAIL_REQUIRED" });
    if (anonymous && !settings.allowAnonymous) throw new AuthError(422, { error: "COMMENT_NAME_REQUIRED" });
    if (data.parentId) {
      if (!settings.nestedReplies) throw conflict("COMMENT_REPLIES_DISABLED");
      await approvedThread(tx, post.id, data.parentId, settings.maxDepth - 1);
    }
    const length = Array.from(data.body).length;
    if (length < settings.minLength || length > settings.maxLength) throw new AuthError(422, { error: "COMMENT_LENGTH" });
    const links = commentLinks(data.body.normalize("NFKC").replace(/\p{Cf}/gu, ""));
    const blocked = isBlockedComment({ name, email: data.email, website: "", body: data.body }, settings);
    const linkRejected = links.length > 0 && (settings.linkPolicy === "reject" ||
      (settings.linkPolicy === "limit" && links.length > settings.maxLinks));
    const spam = (linkRejected && settings.linkPolicy === "reject") || ((blocked || linkRejected) && settings.filterAction === "reject");
    const held = blocked || linkRejected || (settings.linkPolicy === "moderate" && links.length > 0);
    const visitorHash = email ? privateDigest("comment-trust:" + visitor) : null;
    const session = settings.mode === "trusted" && email && token ? await getSession(token, tx) : null;
    const [approved] = settings.mode === "trusted" && email && visitorHash ? await tx.select({ id: comments.id }).from(comments)
      .where(and(eq(comments.authorEmail, email), eq(comments.status, "approved"), isNull(comments.userId),
        session?.email.toLowerCase() === email ? undefined : eq(comments.visitorHash, visitorHash))).limit(1) : [];
    const status = spam ? "spam" : !held && (settings.mode === "auto" || approved) ? "approved" : "pending";
    const text = normalizedBody(data.body);
    const bodyHash = createHash("sha256").update(spam ? "spam:" + text : text).digest("hex");
    if (settings.duplicateSeconds > 0) {
      const since = new Date(Date.now() - settings.duplicateSeconds * 1000);
      const candidates = await tx.select({ body: comments.body, hash: comments.bodyHash }).from(comments)
        .where(and(eq(comments.postId, post.id), gt(comments.createdAt, since),
          or(eq(comments.bodyHash, bodyHash), isNull(comments.bodyHash))));
      if (candidates.some((row) => row.hash === bodyHash || normalizedBody(row.body) === text)) {
        if (spam) return "spam";
        throw conflict("COMMENT_DUPLICATE");
      }
    }
    if (!await reserveAttempt(limitKey("comment-challenge", data.challenge), hour, 1, tx)) {
      throw new AuthError(422, { error: "COMMENT_CHALLENGE_EXPIRED" });
    }
    if (!spam) {
      const cooldown = settings.cooldownSeconds * 1000;
      const identities = [
        ["ip", details.ipHash, Math.max(12, settings.hourlyLimit), Math.min(12_000, cooldown)],
        ["visitor", visitor!, settings.hourlyLimit, cooldown],
        ...(data.email ? [["email", data.email, settings.hourlyLimit, cooldown] as const] : []),
      ] as const;
      for (const [scope, identity, quota, wait] of identities) {
        if (!await reserveAttempt(limitKey("comment-hour-" + scope, identity), hour, quota, tx) ||
          (wait > 0 && !await reserveAttempt(limitKey("comment-cooldown-" + scope, identity), wait, 1, tx))) throw limited();
      }
    }
    await tx.update(comments).set({ bodyHash: null }).where(and(eq(comments.postId, post.id), eq(comments.bodyHash, bodyHash)));
    const [row] = await tx.insert(comments).values({
      postId: post.id, parentId: data.parentId, authorName: name, authorEmail: email,
      body: data.body, bodyHash, visitorHash: spam ? null : visitorHash, status, filtered: spam, ipHash: details.ipHash, userAgent: details.userAgent,
    }).returning({ id: comments.id });
    if (spam) return status;
    await tx.insert(dashboardNotifications).values({
      kind: status === "pending" ? "pending" : "comment",
      postId: post.id, commentId: row.id, targetRef: row.id, title: post.title, actorName: name,
    });
    if (status === "approved") await invalidateComments(tx, [post.id]);
    if (status === "pending" && process.env.SMTP_URL) await enqueue(tx, jobNames.commentMail, { id: row.id });
    return status;
  });
  if (result === "spam") throw declined();
  return result;
}

export async function moderationTotals() {
  return getDb().select({ status: comments.status, total: sql<number>`count(*)::int` }).from(comments).groupBy(comments.status);
}

export async function moderationList({ status, page, focus }: z.infer<typeof moderationQuery>) {
  const pageSize = 100;
  const rows = await getDb().select({ id: comments.id, title: posts.title, permalink: posts.permalink, body: comments.body,
    name: comments.authorName, email: comments.authorEmail, parentId: comments.parentId, createdAt: comments.createdAt, status: comments.status,
    replies: sql<number>`(select count(*)::int from comments as reply where reply.parent_id = ${comments.id})` })
    .from(comments).innerJoin(posts, eq(posts.id, comments.postId)).where(focus ? eq(comments.id, focus) : status === "all" ? undefined : eq(comments.status, status))
    .orderBy(desc(comments.createdAt), desc(comments.id)).limit(pageSize + 1).offset(focus ? 0 : (page - 1) * pageSize);
  return { rows: rows.slice(0, pageSize), hasNext: rows.length > pageSize, offset: focus ? 0 : (page - 1) * pageSize };
}

export async function replyableModerationIds(ids: string[], settings: CommentSettings) {
  if (!settings.nestedReplies || !ids.length) return new Set<string>();

  // Match approvedThread: a reply needs an approved path to the root within the configured depth.
  const { rows } = await getDb().execute<{ id: string }>(sql`
    with recursive thread (id, parent_id, post_id, depth) as (
      select id, parent_id, post_id, 1
      from ${comments}
      where ${inArray(comments.id, ids)} and status = 'approved'
      union all
      select thread.id, parent.parent_id, parent.post_id, thread.depth + 1
      from thread
      join ${comments} as parent on parent.id = thread.parent_id and parent.post_id = thread.post_id
      where parent.status = 'approved' and thread.depth < ${settings.maxDepth}
    )
    select id from thread where parent_id is null
  `);
  return new Set(rows.map(({ id }) => id));
}

export async function moderate(token: string | undefined, payload: z.infer<typeof moderationInput>, details: RequestDetails) {
  return securityTransaction(async (tx) => {
    const actor = await requirePermission("comment:moderate", token, tx);
    const parsedInput = moderationInput.safeParse(payload);
    if (!parsedInput.success) throw new AuthError(400, { error: "INVALID_INPUT" });
    const data = parsedInput.data;
    if (data.action === "settings" || data.action === "reset_settings") {
      const parsed = commentPreferences.safeParse(data.action === "reset_settings" ? defaultCommentSettings : { ...await commentSettings(tx), ...data });
      if (!parsed.success) throw new AuthError(400, { error: "INVALID_INPUT" });
      const value = { ...parsed.data, managedFilters: true };
      await tx.insert(siteSettings).values({ key: "comments", value, updatedBy: actor.id })
        .onConflictDoUpdate({ target: siteSettings.key, set: { value, updatedBy: actor.id } });
      await audit(tx, "comment.settings", details, actor.id, null);
      return;
    }
    if (data.action === "delete_all") {
      await tx.execute(sql`lock table comments in share row exclusive mode`);
      if (await tx.$count(comments) !== data.count) throw conflict("COMMENT_COUNT_CHANGED");
      await tx.update(dashboardNotifications).set({ commentId: null, targetRef: sql`coalesce(${dashboardNotifications.targetRef}, ${dashboardNotifications.commentId}::text)` })
        .where(sql`${dashboardNotifications.commentId} is not null`);
      const affected = await tx.selectDistinct({ postId: comments.postId }).from(comments);
      await tx.delete(comments);
      await audit(tx, "comment.delete_all", details, actor.id, null, { count: data.count }, "comment");
      for (let offset = 0; offset < affected.length; offset += 500) {
        await invalidateComments(tx, affected.slice(offset, offset + 500).map(row => row.postId));
      }
      return;
    }
    if (data.action === "delete") {
      await tx.update(dashboardNotifications).set({ commentId: null, targetRef: sql`coalesce(${dashboardNotifications.targetRef}, ${dashboardNotifications.commentId}::text)` })
        .where(sql`${dashboardNotifications.commentId} in (
          with recursive descendants as (
            select id from comments where ${inArray(comments.id, data.ids)}
            union all select child.id from comments child join descendants parent on child.parent_id = parent.id
          ) select id from descendants
        )`);
      const deleted = await tx.delete(comments).where(inArray(comments.id, data.ids)).returning({ id: comments.id, postId: comments.postId });
      for (const row of deleted) await audit(tx, "comment.delete", details, actor.id, row.id, {}, "comment");
      await invalidateComments(tx, deleted.map((row) => row.postId));
      return;
    }
    if (data.action === "status") {
      const old = await tx.select().from(comments).where(inArray(comments.id, data.ids));
      if (data.status === "approved") {
        const settings = await commentSettings(tx);
        if (old.some((row) => row.filtered || (settings.filterAction === "reject" && row.status !== "approved" && isBlockedComment({
          name: row.authorName, email: row.authorEmail, website: row.authorUrl ?? "", body: row.body,
        }, settings)))) throw new AuthError(422, { error: "COMMENT_CONTENT_REJECTED" });
      }
      await tx.update(comments).set({ status: data.status }).where(inArray(comments.id, data.ids));
      const changed = old.filter((row) => row.status !== data.status);
      for (const row of changed) await audit(tx, "comment." + data.status, details, actor.id, row.id, {}, "comment");
      await invalidateComments(tx, changed.filter((row) => row.status === "approved" || data.status === "approved").map((row) => row.postId));
      return;
    }
    const [parent] = await tx.select({ id: comments.id, postId: comments.postId, title: posts.title }).from(comments)
      .innerJoin(posts, eq(posts.id, comments.postId)).where(and(eq(comments.id, data.id),
      eq(comments.status, "approved")));
    if (!parent) throw missing();
    const settings = await commentSettings(tx);
    if (!settings.nestedReplies) throw conflict("COMMENT_REPLIES_DISABLED");
    await approvedThread(tx, parent.postId, parent.id, settings.maxDepth - 1);
    const [reply] = await tx.insert(comments).values({ parentId: parent.id, postId: parent.postId, authorName: Array.from(actor.name).slice(0, 80).join(""),
      authorEmail: actor.email, body: data.body, userId: actor.id, status: "approved" }).returning({ id: comments.id });
    await tx.insert(dashboardNotifications).values({
      kind: "comment", postId: parent.postId, commentId: reply.id, targetRef: reply.id, title: parent.title, actorName: actor.name,
    });
    await audit(tx, "comment.reply", details, actor.id, reply.id, {}, "comment");
    await invalidateComments(tx, [parent.postId]);
  });
}
