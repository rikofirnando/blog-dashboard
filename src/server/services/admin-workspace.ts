import { statfs } from "node:fs/promises";
import { and, count, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import type { z } from "zod";
import { getDb } from "../../db/client";
import { auditLogs, comments, posts, siteSettings, users } from "../../db/schema";
import { backupStatus } from "../../lib/backup-status";
import { siteProfileInput } from "../../lib/admin-input";
import { hasPermission, requirePermission, type Actor } from "../auth/session";
import { audit, securityTransaction, type RequestDetails } from "./security";

export async function authorOptions() {
  return getDb().select({ id: users.id, name: users.name, active: users.isActive }).from(users).orderBy(users.name);
}

export async function dashboard(actor: Actor) {
  const db = getDb();
  const scope = and(isNull(posts.deletedAt), hasPermission(actor, "post:read") ? undefined : eq(posts.authorId, actor.id));
  const summary = await db.select({ status: posts.status, count: count() }).from(posts).where(scope).groupBy(posts.status);
  const list = (status: string) => db.select({
    id: posts.id, title: posts.title, updatedAt: posts.updatedAt, publishedAt: posts.publishedAt,
  }).from(posts).where(and(scope, eq(posts.status, status)))
    .orderBy(status === "scheduled" ? posts.publishedAt : desc(posts.updatedAt)).limit(6);
  const [drafts, scheduled, pending, backup, disk] = await Promise.all([
    list("draft"), list("scheduled"),
    hasPermission(actor, "comment:moderate") ? db.select({ count: count() }).from(comments)
      .where(eq(comments.status, "pending")).then(([row]) => row.count) : null,
    actor.isSuperAdmin ? db.select({ key: siteSettings.key, value: siteSettings.value }).from(siteSettings)
      .where(inArray(siteSettings.key, ["backup.lastRun", "backup.lastCheck"]))
      .then((rows) => ({
        run: backupStatus.safeParse(rows.find((row) => row.key === "backup.lastRun")?.value).data,
        check: backupStatus.safeParse(rows.find((row) => row.key === "backup.lastCheck")?.value).data,
      })) : null,
    actor.isSuperAdmin ? statfs(process.env.UPLOADS_DIR ?? process.cwd())
      .then((fs) => fs.bavail * fs.bsize).catch(() => null) : null,
  ]);
  return { summary, drafts, scheduled, pending, backup, disk };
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
