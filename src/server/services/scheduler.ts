import { isDeepStrictEqual } from "node:util";
import { and, asc, desc, eq, gt, inArray, isNotNull, isNull, lte, or, sql } from "drizzle-orm";
import type { z } from "zod";
import { getDb } from "../../db/client";
import { dashboardNotifications, media, posts, schedulerRules, schedulerTasks, userPermissions, users } from "../../db/schema";
import { mediaUrl } from "../../lib/media-path";
import { nextRuleSlot, type schedulerInput, type SocialSchedule } from "../../lib/scheduler-input";
import { enqueue, jobNames } from "../../worker/queues";
import { AuthError, conflict, forbidden } from "../auth/errors";
import { hasPermission, requireManagementPermission, requirePermission, type Actor } from "../auth/session";
import { publishSchedulerDraft } from "./posts";
import { siteUrl } from "./public-blog";
import { audit, securityTransaction, type RequestDetails, type Transaction } from "./security";

const workerDetails = { ipHash: "", userAgent: null };
const executableTask = or(isNotNull(schedulerTasks.ruleId), eq(schedulerTasks.target, "social"));
const pending = inArray(schedulerTasks.status, ["queued", "running"]);
type Task = typeof schedulerTasks.$inferSelect;

function webhook() {
  const token = process.env.SOCIAL_WEBHOOK_TOKEN;
  if (!token || !/^[\x21-\x7e]+$/.test(token)) return;
  try {
    const url = new URL(process.env.SOCIAL_WEBHOOK_URL ?? "");
    if (url.protocol === "https:" && !url.username && !url.password && !url.hash) return { url, token };
  } catch { return; }
}

function authorScope(actor: Actor) {
  return hasPermission(actor, "post:read") ? undefined : eq(posts.authorId, actor.id);
}

async function postForTask(tx: Transaction, actor: Actor, postId: string, target: Task["target"], dueAt: Date) {
  const [post] = await tx.select().from(posts).where(and(eq(posts.id, postId), isNull(posts.deletedAt), authorScope(actor)));
  if (!post) throw new AuthError(404, { error: "POST_NOT_FOUND" });
  if (target === "publish" && post.status !== "draft") throw conflict("SCHEDULER_DRAFT_REQUIRED");
  if (target === "social" && post.status !== "published" &&
    !(post.status === "scheduled" && post.publishedAt && +post.publishedAt <= +dueAt)) {
    throw conflict("SCHEDULER_PUBLISHED_REQUIRED");
  }
  return post;
}

async function addTask(tx: Transaction, entry: typeof schedulerTasks.$inferInsert, details: RequestDetails) {
  const [task] = await tx.insert(schedulerTasks).values(entry).returning();
  await enqueue(tx, jobNames.scheduler, { id: task.id }, task.dueAt);
  await audit(tx, "scheduler.queued", details, task.actorId, task.id, { postId: task.postId, target: task.target }, "scheduler");
  return task;
}

export async function manageScheduler(token: string | undefined, data: z.infer<typeof schedulerInput>, details: RequestDetails) {
  return securityTransaction(async (tx) => {
    const actor = await requireManagementPermission("scheduler:manage", token, tx);
    const [rule] = data.id ? await tx.select().from(schedulerRules).where(eq(schedulerRules.id, data.id)) : [];
    if (data.id && !rule) throw new AuthError(404, { error: "SCHEDULER_RULE_NOT_FOUND" });
    if (data.action === "delete" && rule?.templateNumber) throw conflict("SCHEDULER_TEMPLATE");
    if (data.action === "assign" && rule) {
      const target = rule.target === "social" ? "social" : "publish";
      if (!hasPermission(actor, "post:publish")) throw forbidden("post:publish");
      if (!rule.active) throw conflict("SCHEDULER_RULE_INACTIVE");
      if (rule.target !== "publish" && !webhook()) throw conflict("SOCIAL_WEBHOOK_UNAVAILABLE");
      const reservations = await tx.select({ dueAt: schedulerTasks.dueAt }).from(schedulerTasks)
        .where(and(eq(schedulerTasks.ruleId, rule.id), pending));
      const reserved = new Set(reservations.map(({ dueAt }) => +dueAt));
      let dueAt = nextRuleSlot(rule, new Date());
      while (dueAt && reserved.has(+dueAt)) dueAt = nextRuleSlot(rule, dueAt);
      if (!dueAt) throw conflict("SCHEDULER_NO_SLOT");
      const post = await postForTask(tx, actor, data.postId, target, dueAt);
      const [duplicate] = await tx.select({ id: schedulerTasks.id }).from(schedulerTasks).where(and(
        eq(schedulerTasks.postId, data.postId), eq(schedulerTasks.target, target), pending,
        rule.target === "social" ? eq(schedulerTasks.ruleId, rule.id) : undefined,
      )).limit(1);
      if (duplicate) throw conflict("SCHEDULER_ALREADY_QUEUED");
      const task = await addTask(tx, {
        actorId: actor.id, ruleId: rule.id, postId: data.postId, target,
        platforms: rule.platforms, format: rule.format, dueAt,
      }, details);
      await tx.insert(dashboardNotifications).values({
        kind: "scheduled", postId: post.id, title: post.title, rule: rule.name, actorName: actor.name, airingAt: task.dueAt,
      });
      return task;
    }
    const changedSlot = rule && data.action === "save" && (rule.hour !== data.rule.hour || rule.minute !== data.rule.minute ||
      rule.days.join() !== data.rule.days.join() || !isDeepStrictEqual(rule.schedule, data.rule.schedule ?? null) || (!rule.active && data.rule.active));
    const affectsQueue = rule && (data.action === "delete" || (data.action === "save" &&
      (changedSlot || rule.active !== data.rule.active || rule.target !== data.rule.target)));
    if (rule && affectsQueue) {
      const [entry] = await tx.select({ id: schedulerTasks.id }).from(schedulerTasks)
        .where(and(eq(schedulerTasks.ruleId, rule.id), pending)).limit(1);
      if (entry && !hasPermission(actor, "post:publish")) throw forbidden("post:publish");
      const [running] = await tx.select({ id: schedulerTasks.id }).from(schedulerTasks).where(and(
        eq(schedulerTasks.ruleId, rule.id), eq(schedulerTasks.status, "running"), gt(schedulerTasks.leaseUntil, sql`now()`),
      )).limit(1);
      if (running) throw conflict("SCHEDULER_RULE_RUNNING");
    }
    if (data.action === "delete") {
      await tx.update(schedulerTasks).set({ status: "cancelled", message: "Rule dihapus." })
        .where(and(eq(schedulerTasks.ruleId, data.id), pending));
      await tx.delete(schedulerRules).where(eq(schedulerRules.id, data.id));
      await audit(tx, "scheduler.rule_deleted", details, actor.id, data.id, {}, "scheduler");
      return { id: data.id };
    }
    if (data.action !== "save") throw new AuthError(404, { error: "SCHEDULER_RULE_NOT_FOUND" });
    if (data.rule.schedule?.frequency === "once" && (changedSlot || !rule) && !nextRuleSlot(data.rule, new Date())) throw conflict("SCHEDULER_NO_SLOT");
    const [saved] = rule
      ? await tx.update(schedulerRules).set({ ...data.rule, schedule: data.rule.schedule ?? null }).where(eq(schedulerRules.id, rule.id)).returning()
      : await tx.insert(schedulerRules).values(data.rule).returning();
    if (rule) {
      if (saved.target !== rule.target) {
        await tx.update(schedulerTasks).set({ status: "cancelled", message: "Target rule berubah." })
          .where(and(eq(schedulerTasks.ruleId, rule.id), pending));
      } else if (changedSlot) {
        const queued = await tx.select({ id: schedulerTasks.id, status: schedulerTasks.status, dueAt: schedulerTasks.dueAt, attempts: schedulerTasks.attempts,
          postStatus: posts.status, publishedAt: posts.publishedAt })
          .from(schedulerTasks).innerJoin(posts, eq(posts.id, schedulerTasks.postId)).where(and(eq(schedulerTasks.ruleId, saved.id), pending)).orderBy(asc(schedulerTasks.dueAt), schedulerTasks.id);
        const reserved = new Set(queued.filter((task) => task.status !== "queued" || task.attempts > 0).map(({ dueAt }) => +dueAt));
        let cursor = new Date();
        for (const task of queued.filter((task) => task.status === "queued" && task.attempts === 0)) {
          let dueAt = nextRuleSlot(saved, cursor);
          while (dueAt && reserved.has(+dueAt)) dueAt = nextRuleSlot(saved, dueAt);
          if (!dueAt) throw conflict("SCHEDULER_NO_SLOT");
          if (saved.target === "social" && task.postStatus === "scheduled" && task.publishedAt && +task.publishedAt > +dueAt) {
            throw conflict("SCHEDULER_PUBLISHED_REQUIRED");
          }
          await tx.update(schedulerTasks).set({ dueAt }).where(eq(schedulerTasks.id, task.id));
          cursor = dueAt;
        }
      }
    }
    await audit(tx, "scheduler.rule_saved", details, actor.id, saved.id, {}, "scheduler");
    return saved;
  });
}

export async function scheduleSocial(token: string | undefined, data: SocialSchedule, details: RequestDetails) {
  return securityTransaction(async (tx) => {
    const actor = await requirePermission("post:publish", token, tx);
    const dueAt = data.date && data.time ? new Date(data.date + "T" + data.time + ":00+07:00") : new Date();
    if (data.date && +dueAt <= Date.now()) throw new AuthError(400, { error: "SCHEDULE_MUST_BE_FUTURE" });
    await postForTask(tx, actor, data.postId, "social", dueAt);
    if (!webhook()) throw conflict("SOCIAL_WEBHOOK_UNAVAILABLE");
    return addTask(tx, { actorId: actor.id, postId: data.postId, target: "social", platforms: data.platforms, format: data.format, dueAt }, details);
  });
}

export async function schedulerWorkspace(actor: Actor, focus?: string) {
  const db = getDb();
  const canPublish = hasPermission(actor, "post:publish");
  const [rules, articles, tasks] = await Promise.all([
    db.select().from(schedulerRules).orderBy(asc(schedulerRules.templateNumber), asc(schedulerRules.name)),
    canPublish ? db.select({ id: posts.id, title: posts.title, status: posts.status }).from(posts)
      .where(and(authorScope(actor), isNull(posts.deletedAt), inArray(posts.status, ["draft", "published", "scheduled"])))
      .orderBy(desc(posts.updatedAt)).limit(100) : [],
    canPublish ? db.select({ id: schedulerTasks.id, target: schedulerTasks.target, status: schedulerTasks.status,
      dueAt: schedulerTasks.dueAt, message: schedulerTasks.message, postId: posts.id, title: posts.title, ruleName: schedulerRules.name })
      .from(schedulerTasks).innerJoin(posts, eq(posts.id, schedulerTasks.postId))
      .leftJoin(schedulerRules, eq(schedulerRules.id, schedulerTasks.ruleId)).where(and(authorScope(actor), or(
        focus ? eq(posts.id, focus) : undefined, pending, inArray(schedulerTasks.id, db.select({ id: schedulerTasks.id }).from(schedulerTasks)
          .innerJoin(posts, eq(posts.id, schedulerTasks.postId)).where(and(authorScope(actor), sql`not (${pending})`))
          .orderBy(desc(schedulerTasks.dueAt)).limit(50)),
      ))).orderBy(sql`case when ${pending} then 0 else 1 end`,
        sql`case when ${pending} then ${schedulerTasks.dueAt} end asc`, desc(schedulerTasks.dueAt)) : [],
  ]);
  return { rules, articles, tasks, socialAvailable: !!webhook() };
}

// While queued, leaseUntil is the retry backoff. While running, it expires the claim.
const runnable = and(executableTask, lte(schedulerTasks.dueAt, sql`now()`), pending,
  or(isNull(schedulerTasks.leaseUntil), lte(schedulerTasks.leaseUntil, sql`now()`)));

async function claim(id: string) {
  return securityTransaction(async (tx) => {
    const [task] = await tx.select({ entry: schedulerTasks, ruleActive: schedulerRules.active }).from(schedulerTasks)
      .leftJoin(schedulerRules, eq(schedulerRules.id, schedulerTasks.ruleId))
      .where(and(eq(schedulerTasks.id, id), runnable));
    if (!task || task.ruleActive === false) return;
    const { entry } = task;
    const [actor] = entry.actorId ? await tx.select({ id: users.id }).from(users)
      .leftJoin(userPermissions, and(eq(userPermissions.userId, users.id), eq(userPermissions.permission, "post:publish")))
      .where(and(eq(users.id, entry.actorId), eq(users.isActive, true), or(eq(users.isSuperAdmin, false), eq(users.totpEnabled, true)),
        or(eq(users.isSuperAdmin, true), eq(userPermissions.permission, "post:publish")))) : [];
    if (!actor || entry.attempts >= 3) {
      const message = actor ? "Batas percobaan tercapai." : "Izin penerbit yang menjadwalkan sudah tidak aktif.";
      await tx.update(schedulerTasks).set({ status: "failed", leaseUntil: null, message }).where(eq(schedulerTasks.id, id));
      await audit(tx, "scheduler.failed", workerDetails, entry.actorId, id, { postId: entry.postId }, "scheduler");
      return;
    }
    const [claimed] = await tx.update(schedulerTasks).set({
      status: "running", attempts: entry.attempts + 1, leaseUntil: new Date(Date.now() + 120_000),
    }).where(eq(schedulerTasks.id, id)).returning();
    return claimed;
  });
}

async function finish(tx: Transaction, task: Task, status: Task["status"], message: string | null = null) {
  const [updated] = await tx.update(schedulerTasks).set({ status, message,
    leaseUntil: status === "queued" ? new Date(Date.now() + 30_000 * task.attempts) : null })
    .where(and(eq(schedulerTasks.id, task.id), eq(schedulerTasks.status, "running"), eq(schedulerTasks.attempts, task.attempts)))
    .returning({ id: schedulerTasks.id });
  if (updated && status !== "queued") {
    await audit(tx, "scheduler." + status, workerDetails, task.actorId, task.id, { postId: task.postId }, "scheduler");
  }
}

async function dispatchSocial(task: Task) {
  const destination = webhook();
  if (!destination) throw new Error("Webhook posting sosial belum dikonfigurasi.");
  const [record] = await getDb().select({ post: posts, cover: media.storagePath }).from(posts)
    .leftJoin(media, and(eq(media.id, posts.coverMediaId), eq(media.status, "ready")))
    .where(and(eq(posts.id, task.postId), isNull(posts.deletedAt)));
  if (!record || record.post.status !== "published") throw new Error("Artikel belum terbit.");
  const { post, cover } = record;
  const coverPath = cover && mediaUrl(cover);
  const formats = task.format === "both" ? ["post", "story"] as const : [task.format];
  for (const format of formats) {
    const id = task.format === "both" ? task.id + "-" + format : task.id;
    const response = await fetch(destination.url, {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(15_000),
      headers: { Authorization: "Bearer " + destination.token, "Content-Type": "application/json", "Idempotency-Key": id },
      body: JSON.stringify({
        id, postId: task.postId, platforms: task.platforms, format,
        url: siteUrl("/p/" + post.permalink), title: post.seoTitle || post.title, description: post.metaDescription || post.excerpt,
        imageUrl: siteUrl(coverPath || "/og/" + post.permalink + ".png"), scheduledAt: task.dueAt.toISOString(),
      }),
    });
    await response.body?.cancel().catch(() => {});
    if (!response.ok) throw new Error("Webhook menolak format " + format + " (HTTP " + response.status + ").");
  }
}

export async function runSchedulerTask(id: string) {
  const task = await claim(id);
  if (!task) return;
  try {
    if (task.target === "publish") {
      await securityTransaction(async (tx) => {
        const [current] = await tx.select({ id: schedulerTasks.id }).from(schedulerTasks).where(and(
          eq(schedulerTasks.id, task.id), eq(schedulerTasks.status, "running"), eq(schedulerTasks.attempts, task.attempts),
          gt(schedulerTasks.leaseUntil, sql`now()`),
        ));
        if (!current) return;
        const post = await publishSchedulerDraft(tx, task.postId);
        const [rule] = task.ruleId ? await tx.select({ name: schedulerRules.name, target: schedulerRules.target }).from(schedulerRules)
          .where(eq(schedulerRules.id, task.ruleId)) : [];
        await tx.insert(dashboardNotifications).values({
          kind: "published", postId: post.id, title: post.title, rule: rule?.name, airingAt: post.publishedAt,
        });
        if (rule?.target === "both") await addTask(tx, {
          actorId: task.actorId, ruleId: task.ruleId, postId: task.postId, target: "social",
          platforms: task.platforms, format: task.format, dueAt: new Date(),
        }, workerDetails);
        await finish(tx, task, "published", `Terbit otomatis pada ${post.publishedAt!.toISOString()}`);
      });
    } else {
      await dispatchSocial(task);
      await securityTransaction((tx) => finish(tx, task, "dispatched"));
    }
  } catch (error) {
    const status = task.attempts >= 3 || error instanceof AuthError ? "failed" : "queued";
    const message = error instanceof AuthError ? "Artikel gagal memenuhi syarat publikasi. Periksa status, isi, dan media artikel sebelum menjadwalkan ulang."
      : error instanceof Error && /^(Webhook|Artikel)/.test(error.message) ? error.message + " Periksa pengaturan atau status artikel."
        : "Eksekusi scheduler gagal. Periksa worker, lalu jadwalkan ulang bila perlu.";
    await securityTransaction((tx) => finish(tx, task, status, message));
  }
}

export async function runDueScheduler() {
  const due = await getDb().select({ id: schedulerTasks.id }).from(schedulerTasks).leftJoin(schedulerRules, eq(schedulerRules.id, schedulerTasks.ruleId))
    .where(and(runnable, or(isNull(schedulerTasks.ruleId), eq(schedulerRules.active, true))))
    .orderBy(asc(schedulerTasks.dueAt)).limit(40);
  for (const { id } of due) await runSchedulerTask(id);
}
