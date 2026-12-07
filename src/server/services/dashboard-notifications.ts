import { and, count, desc, eq, inArray, isNull, lt, or, sql } from "drizzle-orm";
import type { z } from "zod";
import { getDb } from "../../db/client";
import { comments, dashboardNotificationReads as reads, dashboardNotifications as notices, posts } from "../../db/schema";
import type { notificationQuery, notificationReadInput } from "../../lib/dashboard-notifications";
import { hasPermission, type Actor } from "../auth/session";

function scope(actor: Actor) {
  return or(
    hasPermission(actor, "comment:moderate") ? inArray(notices.kind, ["comment", "pending"]) : undefined,
    and(inArray(notices.kind, ["scheduled", "published"]),
      hasPermission(actor, "post:read") ? undefined : eq(posts.authorId, actor.id)),
  );
}

const pageSize = 30;

export async function readNotifications(actor: Actor, query: z.infer<typeof notificationQuery>) {
  const db = getDb();
  const joinRead = and(eq(reads.userId, actor.id), eq(reads.notificationId, notices.id));
  const visible = scope(actor);
  const unread = isNull(reads.notificationId);
  const [rows, [total]] = await Promise.all([
    db.select({
      id: sql<string>`${notices.id}::text`, kind: notices.kind, title: notices.title,
      commentId: notices.commentId, postId: notices.postId, rule: notices.rule, actorName: notices.actorName, snippet: sql<string | null>`left(${comments.body}, 160)`,
      airingAt: notices.airingAt, createdAt: notices.createdAt, unread: sql<boolean>`${unread}`,
    }).from(notices).innerJoin(posts, eq(posts.id, notices.postId)).leftJoin(reads, joinRead)
      .leftJoin(comments, eq(comments.id, notices.commentId))
      .where(and(visible, query.unread === "true" ? unread : undefined, query.before ? lt(notices.id, BigInt(query.before)) : undefined))
      .orderBy(desc(notices.id)).limit(pageSize + 1),
    db.select({ value: count() }).from(notices).innerJoin(posts, eq(posts.id, notices.postId)).leftJoin(reads, joinRead)
      .where(and(visible, unread)),
  ]);
  const items = rows.slice(0, pageSize).map(({ commentId, postId, ...row }) => ({
    ...row,
    href: commentId ? `/admin/comments?status=all&focus=${commentId}#comment-${commentId}` :
      `/admin/posts/${postId}`,
  }));
  return { items, unread: total.value, next: rows.length > pageSize ? items.at(-1)!.id : null };
}

export async function markNotificationsRead(actor: Actor, input: z.infer<typeof notificationReadInput>) {
  const db = getDb();
  await db.insert(reads).select(
    db.select({
      userId: sql<string>`${actor.id}::uuid`.as("user_id"),
      notificationId: notices.id,
    }).from(notices).innerJoin(posts, eq(posts.id, notices.postId))
      .leftJoin(reads, and(eq(reads.userId, actor.id), eq(reads.notificationId, notices.id)))
      .where(and(scope(actor), isNull(reads.notificationId), "id" in input ? eq(notices.id, BigInt(input.id)) : undefined)),
  ).onConflictDoNothing();
}
