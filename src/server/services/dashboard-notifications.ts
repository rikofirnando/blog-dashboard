import { and, asc, count, desc, eq, gte, ilike, inArray, isNull, lt, or, sql } from "drizzle-orm";
import type { z } from "zod";
import { getDb } from "@/db/client";
import { comments, dashboardNotificationReads as reads, dashboardNotifications as notices, posts, publicSubmissions, registrationRequests, schedulerTasks } from "@/db/schema";
import type { NotificationPageFilters, notificationQuery, notificationReadInput } from "@/lib/dashboard-notifications";
import { PAGE_SIZE, paginate } from "@/lib/pagination";
import { readAdPositions } from "@/lib/public-submissions";
import { canManageFeedback, submissionHref } from "./public-submissions";
import { hasManagementPermission, hasPermission, type Actor } from "../auth/session";
import { audit, type RequestDetails } from "./security";

function scope(actor: Actor) {
  return or(
    actor.isSuperAdmin ? inArray(notices.kind, ["registration", "security"]) : undefined,
    canManageFeedback(actor) ? eq(notices.kind, "feedback") : undefined,
    hasManagementPermission(actor, "ads:manage") ? eq(notices.kind, "ad_request") : undefined,
    hasPermission(actor, "comment:moderate") ? inArray(notices.kind, ["comment", "pending"]) : undefined,
    and(inArray(notices.kind, ["scheduled", "published"]),
      hasPermission(actor, "post:read") ? undefined : eq(posts.authorId, actor.id)),
  );
}

function readJoin(actor: Actor) {
  return and(eq(reads.userId, actor.id), eq(reads.notificationId, notices.id));
}

export async function unreadNotifications(actor: Actor) {
  const [total] = await getDb().select({ value: count() }).from(notices)
    .leftJoin(posts, eq(posts.id, notices.postId)).leftJoin(reads, readJoin(actor))
    .where(and(scope(actor), isNull(reads.notificationId)));
  return total.value;
}

export async function readNotifications(actor: Actor, query: z.infer<typeof notificationQuery> & NotificationPageFilters, paged = false, now = Date.now()) {
  const db = getDb();
  const unread = isNull(reads.notificationId);
  const phrase = query.q ? "%" + query.q.replace(/[\\%_]/g, "\\$&") + "%" : undefined;
  const submissionJoin = eq(publicSubmissions.id, notices.submissionId);
  const selected = and(scope(actor), isNull(reads.hiddenAt), query.unread === "true" ? unread : undefined,
    paged && query.days ? gte(notices.createdAt, new Date(now - Number(query.days) * 86_400_000)) : undefined,
    query.before ? lt(notices.id, BigInt(query.before)) : undefined,
    query.type === "comment" ? inArray(notices.kind, ["comment", "pending"]) : query.type === "publication" ? inArray(notices.kind, ["scheduled", "published"]) : query.type ? eq(notices.kind, query.type) : undefined,
    phrase ? or(ilike(notices.title, phrase), ilike(notices.actorName, phrase), ilike(notices.rule, phrase), ilike(comments.body, phrase),
      and(eq(notices.kind, "feedback"), ilike(publicSubmissions.body, phrase))) : undefined);
  const [unreadCount, [total]] = await Promise.all([
    unreadNotifications(actor),
    paged ? db.select({ value: count() }).from(notices).leftJoin(posts, eq(posts.id, notices.postId))
      .leftJoin(reads, readJoin(actor)).leftJoin(comments, eq(comments.id, notices.commentId))
      .leftJoin(publicSubmissions, submissionJoin).where(selected) : [{ value: 0 }],
  ]);
  const { current } = paginate(total.value, query.page);
  const pageSize = paged ? PAGE_SIZE : query.limit ? 5 : 30;
  // Keep existing ID-based cursors for API consumers; the topbar requests an unpaged recent feed.
  const direction = paged && query.sort === "oldest" ? asc : desc;
  const order = paged || (query.limit && !query.before)
    ? [direction(notices.createdAt), direction(notices.id)] : [desc(notices.id)];
  const rows = await db.select({
    id: sql<string>`${notices.id}::text`, kind: notices.kind, title: notices.title, targetRef: notices.targetRef,
    submissionId: notices.submissionId, commentId: notices.commentId, postId: notices.postId, permalink: posts.permalink,
    postStatus: posts.status, deletedAt: posts.deletedAt, rule: notices.rule, actorName: notices.actorName,
    snippet: sql<string | null>`left(case when ${notices.kind} = 'feedback' then ${publicSubmissions.body} else ${comments.body} end, 160)`, positions: publicSubmissions.positions, category: publicSubmissions.category,
    registrationId: registrationRequests.id,
    taskId: sql<string | null>`(select ${schedulerTasks.id} from ${schedulerTasks}
      where ${schedulerTasks.postId} = ${notices.postId}
        and ${notices.kind} in ('scheduled', 'published')
        and (${notices.kind} = 'scheduled' or (${schedulerTasks.target} = 'publish' and ${schedulerTasks.status} = 'published'))
      order by (${schedulerTasks.dueAt} = ${notices.airingAt}) desc nulls last, ${schedulerTasks.dueAt} desc
      limit 1)`,
    airingAt: notices.airingAt, createdAt: notices.createdAt, unread: sql<boolean>`${unread}`,
  }).from(notices).leftJoin(posts, eq(posts.id, notices.postId)).leftJoin(reads, readJoin(actor))
    .leftJoin(comments, eq(comments.id, notices.commentId)).leftJoin(publicSubmissions, submissionJoin)
    .leftJoin(registrationRequests, and(eq(notices.kind, "registration"), sql`${registrationRequests.id}::text = ${notices.targetRef}`))
    .where(selected).orderBy(...order).limit(pageSize + Number(!paged && !query.limit)).offset((current - 1) * pageSize);
  const schedulerAccess = hasManagementPermission(actor, "scheduler:manage") && hasPermission(actor, "post:publish");
  const items = rows.slice(0, pageSize).map(({ submissionId, commentId, postId, permalink, postStatus, deletedAt, taskId, category, positions, registrationId, targetRef, ...row }) => {
    const { kind } = row;
    let href = "";
    const otpChannel = kind !== "security" ? undefined
      : row.rule === "telegram" ? "Telegram" as const
      : row.rule === "email" ? "Email" as const
      : row.rule === "whatsapp" ? "WhatsApp" as const : undefined;
    const otpWarning = kind === "security" && ["Percobaan verifikasi OTP terkunci", "Pengiriman OTP bermasalah"].includes(row.title);
    if (kind === "security") href = (otpChannel || otpWarning) && hasPermission(actor, "settings:manage")
      ? "/admin/settings#otp-delivery" : "/admin/audit";
    else if (kind === "registration") href = registrationId
      ? `/admin/users?tab=approval&focus=${registrationId}#registration-${registrationId}` : targetRef ? "" : "/admin/users?tab=approval";
    else if (kind === "ad_request" || kind === "feedback") href = submissionId ? submissionHref(kind, submissionId) : "";
    else if (kind === "comment" || kind === "pending") href = commentId
      ? `/admin/comments?status=all&focus=${commentId}#comment-${commentId}` : targetRef ? "" : "/admin/comments?status=all";
    else if (postId && !deletedAt) href = schedulerAccess && taskId ? `/admin/scheduler?focus=${postId}&task=${taskId}#scheduler-queue`
      : postStatus === "published" ? `/p/${permalink}` : `/admin/posts/${postId}`;
    return { ...row, postId, otpChannel, otpWarning,
      rule: kind === "security" ? null : row.rule, href: href || "/admin/notifications?missing=true", missing: !href,
      positions: kind === "ad_request" ? readAdPositions(positions, category ?? undefined) : undefined };
  });
  return { items, unread: unreadCount, next: !query.limit && rows.length > pageSize ? items.at(-1)!.id : null, total: total.value, page: current };
}

export async function markNotificationsRead(actor: Actor, input: z.infer<typeof notificationReadInput>, details: RequestDetails = { ipHash: "", userAgent: null }) {
  const db = getDb();
  if ("hideRead" in input) {
    await db.transaction(async (tx) => {
      const visible = tx.select({ id: notices.id }).from(notices).leftJoin(posts, eq(posts.id, notices.postId)).where(scope(actor));
      const rows = await tx.update(reads).set({ hiddenAt: new Date() }).where(and(eq(reads.userId, actor.id),
        isNull(reads.hiddenAt), inArray(reads.notificationId, visible))).returning({ id: reads.notificationId });
      await audit(tx, "notifications.hide_read", details, actor.id, null, { count: rows.length });
    });
    return;
  }
  await db.insert(reads).select(
    db.select({ userId: sql<string>`${actor.id}::uuid`.as("user_id"), notificationId: notices.id,
      hiddenAt: sql<Date | null>`null::timestamptz`.as("hidden_at") })
      .from(notices).leftJoin(posts, eq(posts.id, notices.postId)).leftJoin(reads, readJoin(actor))
      .where(and(scope(actor), isNull(reads.notificationId), "id" in input ? eq(notices.id, BigInt(input.id)) :
        "ids" in input ? inArray(notices.id, input.ids.map(id => BigInt(id))) : undefined)),
  ).onConflictDoNothing();
}
