import { and, count, desc, eq, inArray, isNull, lt, or, sql } from "drizzle-orm";
import type { z } from "zod";
import { getDb } from "../../db/client";
import { comments, dashboardNotificationReads as reads, dashboardNotifications as notices, posts, schedulerTasks } from "../../db/schema";
import type { notificationQuery, notificationReadInput } from "../../lib/dashboard-notifications";
import { canManageFeedback, submissionHref } from "./public-submissions";
import { hasManagementPermission, hasPermission, type Actor } from "../auth/session";

function scope(actor: Actor) {
  return or(
    canManageFeedback(actor) ? eq(notices.kind, "feedback") : undefined,
    hasManagementPermission(actor, "ads:manage") ? eq(notices.kind, "ad_request") : undefined,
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
      submissionId: notices.submissionId, commentId: notices.commentId, postId: notices.postId, permalink: posts.permalink, postStatus: posts.status, deletedAt: posts.deletedAt, rule: notices.rule, actorName: notices.actorName, snippet: sql<string | null>`left(${comments.body}, 160)`,
      taskId: sql<string | null>`(select ${schedulerTasks.id} from ${schedulerTasks}
        where ${schedulerTasks.postId} = ${notices.postId}
          and ${notices.kind} in ('scheduled', 'published')
          and (${notices.kind} = 'scheduled' or (${schedulerTasks.target} = 'publish' and ${schedulerTasks.status} = 'published'))
        order by (${schedulerTasks.dueAt} = ${notices.airingAt}) desc nulls last, ${schedulerTasks.dueAt} desc
        limit 1)`,
      airingAt: notices.airingAt, createdAt: notices.createdAt, unread: sql<boolean>`${unread}`,
    }).from(notices).leftJoin(posts, eq(posts.id, notices.postId)).leftJoin(reads, joinRead)
      .leftJoin(comments, eq(comments.id, notices.commentId))
      .where(and(visible, query.unread === "true" ? unread : undefined, query.before ? lt(notices.id, BigInt(query.before)) : undefined))
      .orderBy(desc(notices.id)).limit(pageSize + 1),
    db.select({ value: count() }).from(notices).leftJoin(posts, eq(posts.id, notices.postId)).leftJoin(reads, joinRead)
      .where(and(visible, unread)),
  ]);
  const schedulerAccess = hasManagementPermission(actor, "scheduler:manage") && hasPermission(actor, "post:publish");
  const items = rows.slice(0, pageSize).map(({ submissionId, commentId, postId, permalink, postStatus, deletedAt, taskId, ...row }) => ({
    ...row,
    href: submissionId && (row.kind === "feedback" || row.kind === "ad_request") ? submissionHref(row.kind, submissionId) : commentId ? `/admin/comments?status=all&focus=${commentId}#comment-${commentId}` :
      row.kind === "comment" || row.kind === "pending" ? "/admin/comments?status=all" :
        schedulerAccess && taskId && !deletedAt ? `/admin/scheduler?focus=${postId}&task=${taskId}#scheduler-queue` :
          postStatus === "published" && !deletedAt ? `/p/${permalink}` : `/admin/posts/${postId}`,
  }));
  return { items, unread: total.value, next: rows.length > pageSize ? items.at(-1)!.id : null };
}

export async function markNotificationsRead(actor: Actor, input: z.infer<typeof notificationReadInput>) {
  const db = getDb();
  await db.insert(reads).select(
    db.select({
      userId: sql<string>`${actor.id}::uuid`.as("user_id"),
      notificationId: notices.id,
    }).from(notices).leftJoin(posts, eq(posts.id, notices.postId))
      .leftJoin(reads, and(eq(reads.userId, actor.id), eq(reads.notificationId, notices.id)))
      .where(and(scope(actor), isNull(reads.notificationId), "id" in input ? eq(notices.id, BigInt(input.id)) : undefined)),
  ).onConflictDoNothing();
}
