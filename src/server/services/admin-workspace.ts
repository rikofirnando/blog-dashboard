import { statfs } from "node:fs/promises";
import { and, asc, count, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import type { z } from "zod";
import { getDb } from "../../db/client";
import { articleReactions, articleVisits, auditLogs, categories, comments, media, posts, registrationRequests, siteSettings, users } from "../../db/schema";
import { backupStatus } from "../../lib/backup-status";
import { uploadsRoot } from "@/worker/storage";
import { siteProfileInput } from "../../lib/admin-input";
import { hasManagementPermission, hasPermission, requirePermission, type Actor } from "../auth/session";
import { unreadSubmissions, canManageFeedback } from "./public-submissions";
import { audit, securityTransaction, type RequestDetails } from "./security";

export async function authorOptions() {
  return getDb().select({ id: users.id, name: users.name, active: users.isActive }).from(users).orderBy(users.name);
}

export async function dashboard(actor: Actor) {
  const db = getDb();
  const scope = and(isNull(posts.deletedAt), hasPermission(actor, "post:read") ? undefined : eq(posts.authorId, actor.id));
  const list = (status: "draft" | "scheduled") => db.select({
    id: posts.id, title: posts.title, authorId: posts.authorId, category: categories.name,
    updatedAt: posts.updatedAt, publishedAt: posts.publishedAt,
  }).from(posts).leftJoin(categories, eq(posts.categoryId, categories.id)).where(and(scope, eq(posts.status, status)))
    .orderBy(status === "scheduled" ? asc(posts.publishedAt) : desc(posts.updatedAt), asc(posts.id)).limit(5);
  const views = db.select({ postId: articleVisits.postId,
    count: sql<number>`sum(${articleVisits.views})`.mapWith(Number).as("view_count"),
  }).from(articleVisits).groupBy(articleVisits.postId).as("views");
  const reactions = db.select({ postId: articleReactions.postId, count: count().as("reaction_count") })
    .from(articleReactions).groupBy(articleReactions.postId).as("reactions");
  const viewCount = sql<number>`coalesce(${views.count}, 0)`.mapWith(Number);
  const reactionCount = sql<number>`coalesce(${reactions.count}, 0)`.mapWith(Number);

  const [summary, drafts, scheduled, pending, backup, disk, totals, popular, feedback, ads, approvals] = await Promise.all([
    db.select({ status: posts.status, count: count() }).from(posts).where(scope).groupBy(posts.status),
    list("draft"), list("scheduled"),
    hasPermission(actor, "comment:moderate") ? db.$count(comments, eq(comments.status, "pending")) : null,
    actor.isSuperAdmin ? db.select({ key: siteSettings.key, value: siteSettings.value }).from(siteSettings)
      .where(inArray(siteSettings.key, ["backup.lastRun", "backup.lastCheck"]))
      .then((rows) => ({
        run: backupStatus.safeParse(rows.find((row) => row.key === "backup.lastRun")?.value).data,
        check: backupStatus.safeParse(rows.find((row) => row.key === "backup.lastCheck")?.value).data,
      })) : null,
    actor.isSuperAdmin ? statfs(uploadsRoot())
      .then((fs) => ({ free: fs.bavail * fs.bsize, total: fs.blocks * fs.bsize, mediaSize: null }))
      .catch(async () => {
        const [entry] = await db.select({ bytes: sql<number>`coalesce(sum(${media.sizeBytes}), 0)`.mapWith(Number) })
          .from(media).where(isNull(media.deletedAt));
        return { free: null, total: null, mediaSize: entry.bytes };
      }) : null,
    db.select({ value: sql<number>`coalesce(sum(${views.count}), 0)`.mapWith(Number) })
      .from(posts).leftJoin(views, eq(views.postId, posts.id)).where(scope),
    db.select({ id: posts.id, title: posts.title, permalink: posts.permalink, views: viewCount, reactions: reactionCount })
      .from(posts).leftJoin(views, eq(views.postId, posts.id)).leftJoin(reactions, eq(reactions.postId, posts.id))
      .where(and(scope, eq(posts.status, "published")))
      .orderBy(desc(viewCount), desc(reactionCount), asc(posts.id)).limit(5),
    canManageFeedback(actor) ? unreadSubmissions("feedback") : null,
    hasManagementPermission(actor, "ads:manage") ? unreadSubmissions("ad_request") : null,
    actor.isSuperAdmin ? db.$count(registrationRequests, eq(registrationRequests.status, "pending")) : null,
  ]);
  return { summary, drafts, scheduled, pending, backup, disk, views: totals[0].value, popular, feedback, ads, approvals };
}

export async function readAudit(page: number) {
  return getDb().select({
    id: sql<string>`${auditLogs.id}::text`, actor: users.name, action: auditLogs.action,
    targetType: auditLogs.targetType, targetId: auditLogs.targetId, createdAt: auditLogs.createdAt,
    metadata: auditLogs.metadata,
  }).from(auditLogs).leftJoin(users, eq(auditLogs.actorId, users.id)).orderBy(desc(auditLogs.id))
    .limit(30).offset((page - 1) * 30);
}

const defaults = siteProfileInput.parse({ title: "Blog Dashboard", description: "", portfolio: "", linkedin: "", github: "" });

export async function getSiteProfile() {
  const [row] = await getDb().select({ value: siteSettings.value }).from(siteSettings).where(eq(siteSettings.key, "site.profile"));
  const profile = siteProfileInput.safeParse({ ...defaults, ...(row?.value as Partial<typeof defaults> | undefined) }).data ?? { ...defaults };
  if (profile.title === "Blog Riko") profile.title = defaults.title;
  return profile;
}

export async function saveSiteProfile(token: string | undefined, data: z.infer<typeof siteProfileInput>, details: RequestDetails) {
  await securityTransaction(async (tx) => {
    const actor = await requirePermission("settings:manage", token, tx);
    await tx.insert(siteSettings).values({ key: "site.profile", value: data, updatedBy: actor.id })
      .onConflictDoUpdate({ target: siteSettings.key, set: { value: data, updatedBy: actor.id } });
    await audit(tx, "settings.updated", details, actor.id, "site.profile", {}, "settings");
  });
}
