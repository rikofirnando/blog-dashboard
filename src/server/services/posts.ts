import { articlePaths, invalidatePublic } from "./public-invalidation";
import { slugify } from "../../lib/slugs";
import { automaticPermalink } from "../../lib/permalink";
import type { JSONContent } from "@tiptap/core";
import { and, asc, desc, eq, exists, gt, ilike, inArray, isNotNull, isNull, lt, lte, or, sql } from "drizzle-orm";
import type { z } from "zod";
import { getDb } from "../../db/client";
import { articleVisits, categories, dashboardNotifications, media, postMedia, postRedirects, postRevisions, posts, postTags, schedulerTasks, series, tags, userPermissions, users } from "../../db/schema";
import type { createPostInput, updatePostInput } from "../../lib/article-input";
import { mediaUrl, mediaIdFromPath } from "../../lib/media-path";
import type { exportInput } from "../../lib/export-input";
import { postListInput } from "../../lib/article-input";
import type { publicationBatchInput } from "../../lib/scheduler-input";
import { articleDocument } from "../../lib/article-input";
import { enqueue, jobNames } from "../../worker/queues";
import { AuthError, conflict, forbidden } from "../auth/errors";
import { hasPermission, requirePermission, requireSession, type Actor } from "../auth/session";
import { renderArticle } from "../render/article";
import { normalizeArticle } from "../render/normalize";
import { requirePostRead, requirePostUpdate } from "./post-authorization";
import { audit, securityTransaction, type Database, type RequestDetails, type Transaction } from "./security";

type Post = typeof posts.$inferSelect;
type PostInput = z.infer<typeof createPostInput>;
type DB = Database | Transaction;
const emptyDocument = { type: "doc", content: [{ type: "paragraph" }] };
const notFound = () => new AuthError(404, { error: "POST_NOT_FOUND" });
const invalid = (error: string) => new AuthError(422, { error });
const workerDetails = { ipHash: "", userAgent: null };
const awaitingPublication = and(eq(schedulerTasks.target, "publish"), inArray(schedulerTasks.status, ["queued", "running"]));
const directPublication = and(awaitingPublication, isNull(schedulerTasks.ruleId));
const publicationFailures: Record<string, string> = {
  POST_NOT_FOUND: "Artikel tidak tersedia. Pulihkan artikel atau jadwalkan artikel lain.",
  ALT_REQUIRED: "Alt text belum lengkap. Lengkapi teks alternatif media, lalu jadwalkan ulang.",
  INVALID_DOCUMENT: "Struktur artikel tidak valid. Buka editor, perbaiki isi, lalu jadwalkan ulang.",
  MEDIA_NOT_READY: "Media belum siap. Periksa Pustaka Media, lalu jadwalkan ulang.",
};

function postReadScope(actor: Actor) {
  return hasPermission(actor, "post:read") ? undefined : eq(posts.authorId, actor.id);
}

function postFilters(db: DB, actor: Actor, filter: z.infer<typeof postListInput>) {
  return and(
    postReadScope(actor),
    filter.authorId ? eq(posts.authorId, filter.authorId) : undefined,
    filter.status ? eq(posts.status, filter.status) : undefined,
    filter.categoryId ? eq(posts.categoryId, filter.categoryId) : undefined,
    filter.tagId ? exists(db.select({ id: postTags.tagId }).from(postTags)
      .where(and(eq(postTags.postId, posts.id), eq(postTags.tagId, filter.tagId)))) : undefined,
    filter.seriesId ? eq(posts.seriesId, filter.seriesId) : undefined,
    filter.permalink ? eq(posts.permalink, filter.permalink) : undefined,
    filter.language ? eq(posts.language, filter.language) : undefined,
    filter.trash === "true" ? isNotNull(posts.deletedAt) : isNull(posts.deletedAt),
    filter.q ? or(ilike(posts.title, "%" + filter.q + "%"), ilike(posts.permalink, "%" + filter.q + "%")) : undefined,
  );
}

export async function countPosts(actor: Actor, filter: z.infer<typeof postListInput>) {
  const db = getDb();
  return db.$count(posts, postFilters(db, actor, filter));
}

export async function countPostTabs(actor: Actor) {
  const active = isNull(posts.deletedAt);
  function countStatus(status: Post["status"]) {
    return sql<number>`count(*) filter (where ${active} and ${eq(posts.status, status)})`.mapWith(Number);
  }
  const [counts] = await getDb().select({
    all: sql<number>`count(*) filter (where ${active})`.mapWith(Number),
    published: countStatus("published"),
    scheduled: countStatus("scheduled"),
    draft: countStatus("draft"),
    archived: countStatus("archived"),
    trash: sql<number>`count(*) filter (where ${isNotNull(posts.deletedAt)})`.mapWith(Number),
  }).from(posts).where(postReadScope(actor));
  return counts;
}

export async function listPosts(actor: Actor, filter: z.infer<typeof postListInput>) {
  const db = getDb();
  const rows = await db.select({
    coverPath: media.storagePath, coverAlt: posts.coverAlt,
    id: posts.id, authorId: posts.authorId, title: posts.title, permalink: posts.permalink,
    status: posts.status, version: posts.version, language: posts.language, categoryId: posts.categoryId,
    views: sql<number>`(select coalesce(sum(${articleVisits.views}), 0) from ${articleVisits} where ${articleVisits.postId} = ${posts.id})`.mapWith(Number),
    readers: sql<number>`(select count(distinct ${articleVisits.reader}) from ${articleVisits} where ${articleVisits.postId} = ${posts.id})`.mapWith(Number),
    deletedAt: posts.deletedAt, publishedAt: posts.publishedAt, updatedAt: posts.updatedAt,
  }).from(posts).leftJoin(media, and(eq(media.id, posts.coverMediaId), eq(media.status, "ready"))).where(postFilters(db, actor, filter)).orderBy(filter.sort === "title" ? asc(posts.title) : filter.sort === "title-desc" ? desc(posts.title)
    : filter.sort === "oldest" ? asc(posts.updatedAt) : desc(posts.updatedAt), asc(posts.id))
    .limit(filter.limit).offset((filter.page - 1) * filter.limit);
  return rows.map(({ coverPath, ...row }) => ({ ...row, coverUrl: coverPath ? mediaUrl(coverPath) : undefined }));
}

async function exportPostBatch(actor: Actor, selection: z.infer<typeof exportInput>, after?: string, limit = 75) {
  const db = getDb();
  const filters = postListInput.parse(selection.scope === "matching" ? selection.filters : {});
  return db.select({
    id: posts.id, title: posts.title, permalink: posts.permalink, status: posts.status, language: posts.language,
    updatedAt: posts.updatedAt, publishedAt: posts.publishedAt, category: categories.name, html: posts.contentHtml, author: users.name,
  }).from(posts).leftJoin(categories, eq(categories.id, posts.categoryId)).leftJoin(users, eq(users.id, posts.authorId)).where(and(
    postFilters(db, actor, filters), after ? gt(posts.id, after) : undefined,
    selection.scope === "selected" ? inArray(posts.id, [...new Set(selection.ids)]) : undefined,
  )).orderBy(asc(posts.id)).limit(limit);
}

export type ExportPost = Awaited<ReturnType<typeof exportPostBatch>>[number];

export async function exportPosts(actor: Actor, selection: z.infer<typeof exportInput>) {
  if (selection.scope === "selected") {
    const db = getDb();
    const ids = [...new Set(selection.ids)];
    const allowed = await db.$count(posts, and(postFilters(db, actor, postListInput.parse({})), inArray(posts.id, ids)));
    if (allowed !== ids.length) throw notFound();
  }
  const initial = await exportPostBatch(actor, selection, undefined, 2);
  if (!initial.length) throw notFound();
  return {
    first: initial[0],
    multiple: initial.length > 1,
    async *rows() {
      yield* initial;
      if (initial.length < 2) return;
      let after = initial[1].id;
      for (;;) {
        const batch = await exportPostBatch(actor, selection, after);
        yield* batch;
        if (batch.length < 75) return;
        after = batch[batch.length - 1].id;
      }
    },
  };
}

async function findPost(db: DB, id: string) {
  const [post] = await db.select().from(posts).where(eq(posts.id, id));
  if (!post) throw notFound();
  return post;
}

async function attachedTags(db: DB, id: string) {
  return db.select({ id: tags.id, name: tags.name, slug: tags.slug }).from(postTags)
    .innerJoin(tags, eq(postTags.tagId, tags.id)).where(eq(postTags.postId, id)).orderBy(tags.name);
}

export async function getPost(actor: Actor, id: string) {
  const db = getDb();
  const post = await findPost(db, id);
  requirePostRead(actor, post.authorId);
  return { ...post, tags: await attachedTags(db, id) };
}

export function taxonomySlug(value: string) {
  const generated = slugify(value).slice(0, 80).replace(/-+$/, "");
  if (!generated) throw invalid("INVALID_SLUG");
  return generated;
}

async function slugAvailable(db: DB, value: string, currentId?: string) {
  const [post] = await db.select({ id: posts.id }).from(posts).where(eq(posts.permalink, value));
  const [redirect] = await db.select({ id: postRedirects.postId }).from(postRedirects)
    .where(eq(postRedirects.oldPermalink, value));
  return (!post || post.id === currentId) && (!redirect || redirect.id === currentId);
}

async function choosePermalink(db: DB, requested: string | undefined, title: string, currentId?: string) {
  if (requested) {
    if (!await slugAvailable(db, requested, currentId)) throw conflict("PERMALINK_EXISTS");
    return requested;
  }
  const stem = automaticPermalink(title);
  let candidate = stem;
  for (let index = 2; !await slugAvailable(db, candidate, currentId); index++) {
    candidate = stem.slice(0, 79 - String(index).length).replace(/-+$/, "") + "-" + index;
  }
  return candidate;
}

async function uncategorized(tx: Transaction) {
  const slug = "uncategorized";
  const [created] = await tx.insert(categories).values({ name: "Uncategorized", slug })
    .onConflictDoNothing({ target: categories.slug }).returning({ id: categories.id });
  if (created) return created.id;
  const [existing] = await tx.select({ id: categories.id }).from(categories).where(eq(categories.slug, slug));
  return existing.id;
}

async function checkReferences(db: DB, data: Pick<PostInput, "categoryId" | "seriesId"> & { authorId?: string }) {
  if (data.categoryId && !(await db.select({ id: categories.id }).from(categories).where(eq(categories.id, data.categoryId))).length) {
    throw invalid("CATEGORY_NOT_FOUND");
  }
  if (data.seriesId && !(await db.select({ id: series.id }).from(series).where(eq(series.id, data.seriesId))).length) {
    throw invalid("SERIES_NOT_FOUND");
  }
  if (data.authorId && !(await db.select({ id: users.id }).from(users).where(and(eq(users.id, data.authorId), eq(users.isActive, true)))).length) {
    throw invalid("AUTHOR_NOT_FOUND");
  }
}

async function checkTranslation(db: DB, group: string | null | undefined, language: string, id?: string) {
  if (!group) return;
  const [existing] = await db.select({ id: posts.id }).from(posts)
    .where(and(eq(posts.translationGroupId, group), eq(posts.language, language)));
  if (existing && existing.id !== id) throw conflict("TRANSLATION_EXISTS");
}

function validatedContent(value: unknown) {
  const document = articleDocument.safeParse(value);
  if (!document.success) throw invalid("INVALID_DOCUMENT");
  return document.data;
}

async function prepareContent(
  db: DB, source: JSONContent, settings: Pick<PostInput, "coverMediaId" | "coverAlt" | "metaDescription">,
  forPublication: boolean, previousId?: string,
) {
  const normalized = normalizeArticle(source);
  if (normalized.missingMedia) throw invalid("INVALID_MEDIA_REFERENCE");
  if (settings.coverMediaId) {
    const kind = normalized.media.get(settings.coverMediaId);
    if (kind && kind !== "image") throw invalid("INVALID_COVER");
    normalized.media.set(settings.coverMediaId, "image");
  }
  if (forPublication) {
    if (normalized.breaks > 1) throw invalid("TOO_MANY_JUMP_BREAKS");
    if (normalized.missingAlt || (settings.coverMediaId && !settings.coverAlt?.trim())) throw invalid("ALT_REQUIRED");
  }
  const ids = [...normalized.media.keys()];
  const assets = ids.length ? await db.select().from(media).where(inArray(media.id, ids)) : [];
  const retained = previousId && assets.some(({ deletedAt }) => deletedAt)
    ? await db.select({ id: postMedia.mediaId }).from(postMedia).where(eq(postMedia.postId, previousId)) : [];
  for (const [id, kind] of normalized.media) {
    if (!assets.some((asset) => asset.id === id && asset.kind === kind && asset.status === "ready" &&
      (!asset.deletedAt || retained.some((ref) => ref.id === asset.id)))) {
      throw invalid("MEDIA_NOT_READY");
    }
  }
  const rendered = await renderArticle(normalized.content, new Map(assets.map((asset) => [asset.id, asset])), settings.metaDescription);
  return { rendered, ids };
}

// Called under the same lock as article writes and media deletion.
export async function refreshMediaReferences(tx: Transaction, affectedIds: string[]) {
  if (!affectedIds.length) return;
  await tx.update(media).set({
    unreferencedAt: sql`CASE WHEN EXISTS (SELECT 1 FROM ${postMedia} WHERE ${postMedia.mediaId} = ${media.id})
      OR EXISTS (SELECT 1 FROM ${posts} WHERE ${posts.coverMediaId} = ${media.id})
      THEN NULL ELSE coalesce(${media.unreferencedAt}, now()) END`,
  }).where(inArray(media.id, affectedIds));
}

async function syncMedia(tx: Transaction, id: string, ids: string[]) {
  const old = await tx.delete(postMedia).where(eq(postMedia.postId, id)).returning({ id: postMedia.mediaId });
  if (ids.length) await tx.insert(postMedia).values(ids.map((mediaId) => ({ postId: id, mediaId })));
  await refreshMediaReferences(tx, [...new Set([...ids, ...old.map((value) => value.id)])]);
}

async function syncTags(tx: Transaction, postId: string, requested: NonNullable<PostInput["tags"]>) {
  const ids = new Set<string>();
  for (const entry of requested) {
    if ("id" in entry) {
      const [tag] = await tx.select({ id: tags.id }).from(tags).where(eq(tags.id, entry.id));
      if (!tag) throw invalid("TAG_NOT_FOUND");
      ids.add(tag.id);
    } else {
      const name = entry.name.trim().toLowerCase();
      const slug = taxonomySlug(name);
      const [sameName] = await tx.select({ id: tags.id }).from(tags).where(sql`lower(btrim(${tags.name})) = lower(btrim(${name}))`)
        .orderBy(tags.id).limit(1);
      if (sameName) { ids.add(sameName.id); continue; }
      const [tag] = await tx.insert(tags).values({ name, slug }).onConflictDoNothing({ target: tags.slug }).returning({ id: tags.id });
      const [existing] = tag ? [tag] : await tx.select({ id: tags.id }).from(tags).where(eq(tags.slug, slug));
      ids.add(existing.id);
    }
  }
  await tx.delete(postTags).where(eq(postTags.postId, postId));
  if (ids.size) await tx.insert(postTags).values([...ids].map((tagId) => ({ postId, tagId })));
}

async function revision(tx: Transaction, post: Post, editorId: string | null, reason: string) {
  await tx.insert(postRevisions).values({
    postId: post.id, version: post.version, title: post.title, contentJson: post.contentJson, reason, editorId,
  });
}

function assertEditable(post: Post, version: number) {
  if (post.deletedAt) throw notFound();
  if (post.version !== version) throw conflict("VERSION_CONFLICT");
}

async function articleAudit(tx: Transaction, action: string, details: RequestDetails, actor: Actor | null, id: string, version: number) {
  await audit(tx, action, details, actor?.id ?? null, id, { version }, "post");
}

export async function createPost(token: string | undefined, data: PostInput, details: RequestDetails) {
  return securityTransaction(async (tx) => {
    const actor = await requirePermission("post:create", token, tx);
    const { tags: selections, contentJson, permalink, permalinkMode, draftId, ...fields } = data;
    if (draftId) {
      const [existing] = await tx.select({ id: posts.id, authorId: posts.authorId }).from(posts).where(eq(posts.id, draftId));
      if (existing) {
        if (existing.authorId !== actor.id) throw forbidden("post:create");
        throw conflict("DRAFT_EXISTS");
      }
    }
    await checkReferences(tx, fields);
    await checkTranslation(tx, fields.translationGroupId, fields.language ?? "id");
    if (fields.seriesOrder && !fields.seriesId) throw invalid("SERIES_REQUIRED");
    const content = await prepareContent(tx, contentJson ?? emptyDocument, fields, false);
    const [post] = await tx.insert(posts).values({
      ...fields, ...content.rendered, id: draftId, authorId: actor.id,
      permalinkMode: permalinkMode ?? (permalink ? "custom" : "automatic"),
      permalink: await choosePermalink(tx, permalinkMode === "automatic" ? undefined : permalink, fields.title),
    }).returning();
    if (selections) await syncTags(tx, post.id, selections);
    await syncMedia(tx, post.id, content.ids);
    await revision(tx, post, actor.id, "add");
    await articleAudit(tx, "post.created", details, actor, post.id, post.version);
    return { ...post, tags: await attachedTags(tx, post.id) };
  });
}

async function savePost(
  tx: Transaction, actor: Actor, previous: Post, data: Omit<z.infer<typeof updatePostInput>, "version" | "reason">,
  reason: string, details: RequestDetails,
) {
  const { tags: selections, contentJson, ...fields } = data;
  if (fields.authorId && fields.authorId !== previous.authorId && !hasPermission(actor, "post:update:any")) {
    throw forbidden("post:update:any");
  }
  const oldPaths = previous.status === "published" ? await articlePaths(tx, previous) : [];
  const effective = { ...previous, ...fields };
  if (!effective.seriesId) effective.seriesOrder = null;
  await checkReferences(tx, fields);
  await checkTranslation(tx, effective.translationGroupId, effective.language, previous.id);
  const automatic = fields.permalinkMode === "automatic";
  const changedAutomatic = automatic && (previous.permalinkMode !== "automatic" || effective.title !== previous.title);
  const permalink = changedAutomatic ? await choosePermalink(tx, undefined, effective.title, previous.id)
    : !automatic && fields.permalink !== undefined ? await choosePermalink(tx, fields.permalink, effective.title, previous.id)
      : previous.permalink;
  const publishing = previous.status === "published" || previous.status === "scheduled";
  const categoryId = publishing && !effective.categoryId ? await uncategorized(tx) : effective.categoryId;
  const content = await prepareContent(tx, contentJson ?? validatedContent(previous.contentJson), effective, publishing, previous.id);
  if (permalink !== previous.permalink) {
    await tx.delete(postRedirects).where(and(eq(postRedirects.oldPermalink, permalink), eq(postRedirects.postId, previous.id)));
    const [wasPublished] = await tx.select({ id: postRevisions.id }).from(postRevisions)
      .where(and(eq(postRevisions.postId, previous.id), eq(postRevisions.reason, "publish"))).limit(1);
    if (previous.status === "published" || wasPublished) {
      await tx.insert(postRedirects).values({ oldPermalink: previous.permalink, postId: previous.id }).onConflictDoNothing();
    }
  }
  const [updated] = await tx.update(posts).set({
    ...fields, ...content.rendered, permalink, categoryId,
    permalinkMode: fields.permalinkMode ?? (fields.permalink === undefined ? previous.permalinkMode : "custom"),
    seriesOrder: effective.seriesOrder, version: previous.version + 1,
  }).where(and(eq(posts.id, previous.id), eq(posts.version, previous.version))).returning();
  if (!updated) throw conflict("VERSION_CONFLICT");
  if (selections) await syncTags(tx, updated.id, selections);
  await syncMedia(tx, updated.id, content.ids);
  if (oldPaths.length) await invalidatePublic(tx, [...oldPaths, ...await articlePaths(tx, updated)]);
  await revision(tx, updated, actor.id, reason);
  await articleAudit(tx, reason === "restore" ? "post.revision_restored" : "post.updated", details, actor, updated.id, updated.version);
  return { ...updated, tags: await attachedTags(tx, updated.id) };
}

export async function updatePost(token: string | undefined, id: string, data: z.infer<typeof updatePostInput>, details: RequestDetails) {
  return securityTransaction(async (tx) => {
    const actor = await requireSession(token, tx);
    const post = await findPost(tx, id);
    requirePostUpdate(actor, post.authorId);
    const { version, reason, ...fields } = data;
    assertEditable(post, version);
    return savePost(tx, actor, post, fields, reason, details);
  });
}

export async function revisions(actor: Actor, id: string, before?: number) {
  const db = getDb();
  const post = await findPost(db, id);
  requirePostUpdate(actor, post.authorId);
  return db.select().from(postRevisions).where(and(eq(postRevisions.postId, id),
    before === undefined ? undefined : lt(postRevisions.version, before)))
    .orderBy(desc(postRevisions.version), desc(postRevisions.createdAt)).limit(100);
}

export async function restoreRevision(token: string | undefined, id: string, revisionId: string, version: number, details: RequestDetails) {
  return securityTransaction(async (tx) => {
    const actor = await requireSession(token, tx);
    const post = await findPost(tx, id);
    requirePostUpdate(actor, post.authorId);
    assertEditable(post, version);
    const [snapshot] = await tx.select().from(postRevisions).where(and(
      eq(postRevisions.id, revisionId), eq(postRevisions.postId, id),
    ));
    if (!snapshot) throw new AuthError(404, { error: "REVISION_NOT_FOUND" });
    return savePost(tx, actor, post, { title: snapshot.title, contentJson: validatedContent(snapshot.contentJson) }, "restore", details);
  });
}

type Transition = "publish" | "schedule" | "unpublish" | "archive";

async function changeStatus(
  tx: Transaction, post: Post, action: Transition, when: Date | undefined, actor: Actor | null, details: RequestDetails,
) {
  const publication = action === "publish" || action === "schedule";
  if (action === "schedule" && (!when || +when <= Date.now())) throw invalid("SCHEDULE_MUST_BE_FUTURE");
  if (action === "publish" && when && +when > Date.now()) throw invalid("PUBLISH_MUST_NOT_BE_FUTURE");
  const content = publication ? await prepareContent(tx, validatedContent(post.contentJson), post, true, post.id) : undefined;
  const categoryId = publication && !post.categoryId ? await uncategorized(tx) : post.categoryId;
  const next = { publish: "published", schedule: "scheduled", unpublish: "draft", archive: "archived" }[action];
  const [updated] = await tx.update(posts).set({
    ...content?.rendered, categoryId, status: next, version: post.version + 1,
    publishedAt: action === "publish" ? when ?? (post.status === "published" ? post.publishedAt : new Date())
      : action === "schedule" ? when : null,
  }).where(eq(posts.id, post.id)).returning();
  if (content) await syncMedia(tx, post.id, content.ids);
  if (action === "schedule") {
    await tx.update(schedulerTasks).set({ status: "cancelled", message: "Artikel dijadwalkan ulang." })
      .where(and(awaitingPublication, eq(schedulerTasks.postId, post.id)));
    await tx.insert(schedulerTasks).values({
      postId: post.id, actorId: actor?.id, dueAt: when!, target: "publish", format: "post", platforms: [],
    });
    await enqueue(tx, jobNames.publish, { id: post.id }, when);
  } else if (post.status === "scheduled") {
    const message = action === "publish" ? `Terbit ${actor ? "secara manual" : "otomatis"} pada ${updated.publishedAt!.toISOString()}`
      : "Jadwal dibatalkan karena status artikel berubah.";
    await tx.update(schedulerTasks).set({ status: action === "publish" ? "published" : "cancelled", message })
      .where(and(directPublication, eq(schedulerTasks.postId, post.id)));
  }
  if (post.status === "published" || updated.status === "published") await invalidatePublic(tx, await articlePaths(tx, updated));
  await revision(tx, updated, actor?.id ?? null, action);
  await articleAudit(tx, "post." + action, details, actor, post.id, updated.version);
  return updated;
}

export async function transitionPost(
  token: string | undefined, id: string, version: number, action: Transition, details: RequestDetails, when?: Date,
) {
  return securityTransaction(async (tx) => {
    const actor = await requirePermission("post:publish", token, tx);
    const post = await findPost(tx, id);
    requirePostRead(actor, post.authorId);
    assertEditable(post, version);
    return changeStatus(tx, post, action, when, actor, details);
  });
}

export async function schedulePosts(
  token: string | undefined, { entries }: z.infer<typeof publicationBatchInput>, details: RequestDetails,
) {
  return securityTransaction(async (tx) => {
    const actor = await requirePermission("post:publish", token, tx);
    for (const { id, version, date, time } of entries) {
      const post = await findPost(tx, id);
      requirePostRead(actor, post.authorId);
      assertEditable(post, version);
      await changeStatus(tx, post, "schedule", new Date(`${date}T${time}:00+07:00`), actor, details);
    }
    return { scheduled: entries.length };
  });
}

export async function publishDue(id: string) {
  try {
    await publishScheduledPost(id);
  } catch (error) {
    if (!(error instanceof AuthError) || error.status >= 500) throw error;
    const message = publicationFailures[error.body.error] ?? "Artikel gagal memenuhi syarat publikasi. Periksa isi dan media, lalu jadwalkan ulang.";
    const handled = await securityTransaction(async (tx) => {
      const post = await findPost(tx, id);
      if (post.deletedAt || post.status !== "scheduled" || !post.publishedAt || +post.publishedAt > Date.now()) return true;
      const [task] = await tx.update(schedulerTasks).set({ status: "failed", message })
        .where(and(directPublication, eq(schedulerTasks.postId, id), eq(schedulerTasks.dueAt, post.publishedAt)))
        .returning({ id: schedulerTasks.id });
      if (!task) return false;
      await changeStatus(tx, post, "unpublish", undefined, null, workerDetails);
      return true;
    });
    if (!handled) throw error;
  }
}

async function publishScheduledPost(id: string) {
  return securityTransaction(async (tx) => {
    const [post] = await tx.select().from(posts).where(and(eq(posts.id, id), eq(posts.status, "scheduled"),
      isNull(posts.deletedAt), lte(posts.publishedAt, sql`now()`)));
    if (post) {
      const published = await changeStatus(tx, post, "publish", undefined, null, workerDetails);
      await tx.insert(dashboardNotifications).values({
        kind: "published", postId: published.id, title: published.title, airingAt: published.publishedAt,
      });
    }
  });
}

export async function publishSchedulerDraft(tx: Transaction, id: string) {
  const post = await findPost(tx, id);
  if (post.deletedAt || post.status !== "draft") throw conflict("SCHEDULER_DRAFT_REQUIRED");
  return changeStatus(tx, post, "publish", undefined, null, workerDetails);
}

export async function publishDuePosts() {
  const due = await getDb().select({ id: posts.id }).from(posts).where(and(eq(posts.status, "scheduled"),
    isNull(posts.deletedAt), lte(posts.publishedAt, sql`now()`))).orderBy(posts.publishedAt).limit(100);
  for (const { id } of due) {
    try { await publishDue(id); }
    catch { console.error("Artikel terjadwal belum dapat diterbitkan."); }
  }
}

async function permanentlyRemove(tx: Transaction, post: Post) {
  const links = await tx.select({ id: postMedia.mediaId }).from(postMedia).where(eq(postMedia.postId, post.id));
  await tx.update(dashboardNotifications).set({ postId: null, commentId: null,
    targetRef: sql`coalesce(${dashboardNotifications.targetRef}, ${dashboardNotifications.commentId}::text, ${dashboardNotifications.postId}::text)` })
    .where(eq(dashboardNotifications.postId, post.id));
  await tx.delete(posts).where(eq(posts.id, post.id));
  await refreshMediaReferences(tx, [...new Set([...links.map(({ id }) => id), ...(post.coverMediaId ? [post.coverMediaId] : [])])]);
}

export async function trashPost(token: string | undefined, id: string, permanent: boolean, details: RequestDetails) {
  return securityTransaction(async (tx) => {
    const actor = await requirePermission("post:delete", token, tx);
    const post = await findPost(tx, id);
    requirePostRead(actor, post.authorId);
    if (post.status === "published") await invalidatePublic(tx, await articlePaths(tx, post));
    let version = post.version;
    if (permanent) {
      if (!post.deletedAt) throw conflict("TRASH_REQUIRED");
      await permanentlyRemove(tx, post);
    } else if (!post.deletedAt) {
      const [trashed] = await tx.update(posts).set({ deletedAt: sql`now()`, version: post.version + 1 })
        .where(eq(posts.id, id)).returning();
      version = trashed.version;
      await tx.update(schedulerTasks).set({ status: "cancelled", message: "Artikel dipindahkan ke Trash." })
        .where(and(directPublication, eq(schedulerTasks.postId, id)));
      await revision(tx, trashed, actor.id, "delete");
    } else {
      return;
    }
    await articleAudit(tx, permanent ? "post.deleted" : "post.trashed", details, actor, id, version);
  });
}

export async function restorePost(token: string | undefined, id: string, details: RequestDetails) {
  return securityTransaction(async (tx) => {
    const actor = await requirePermission("post:delete", token, tx);
    const post = await findPost(tx, id);
    requirePostRead(actor, post.authorId);
    if (!post.deletedAt) throw conflict("TRASH_REQUIRED");
    const [restored] = await tx.update(posts).set({
      deletedAt: null, version: post.version + 1,
      ...(post.status === "scheduled" ? { status: "draft", publishedAt: null } : {}),
    }).where(eq(posts.id, id)).returning();
    await revision(tx, restored, actor.id, "restore");
    if (restored.status === "published") await invalidatePublic(tx, await articlePaths(tx, restored));
    await articleAudit(tx, "post.restored", details, actor, id, restored.version);
    return restored;
  });
}

export async function emptyExpiredTrash() {
  const expired = await getDb().select({ id: posts.id }).from(posts)
    .where(lte(posts.deletedAt, sql`now() - interval '30 days'`)).limit(100);
  for (const { id } of expired) {
    await securityTransaction(async (tx) => {
      const [post] = await tx.select().from(posts).where(and(eq(posts.id, id),
        lte(posts.deletedAt, sql`now() - interval '30 days'`)));
      if (post) {
        await permanentlyRemove(tx, post);
        await articleAudit(tx, "post.trash_expired", workerDetails, null, id, post.version);
      }
    });
  }
}

export async function detachMediaFromPosts(tx: Transaction, actor: Actor, mediaId: string, details: RequestDetails) {
  const linked = await tx.select({ id: postMedia.postId }).from(postMedia).where(eq(postMedia.mediaId, mediaId));
  const covers = await tx.select({ id: posts.id }).from(posts).where(eq(posts.coverMediaId, mediaId));
  const ids = new Set([...linked, ...covers].map(({ id }) => id));

  function remove(node: JSONContent): JSONContent | undefined {
    if (["resizableImage", "localVideo", "audioPlayer", "pdfDocument"].includes(node.type ?? "") && node.attrs?.mediaId === mediaId) {
      return { type: "paragraph" };
    }
    const attrs = { ...node.attrs };
    if (node.type === "localVideo" && attrs.posterId === mediaId) delete attrs.posterId;
    const marks = node.marks?.filter((mark) => {
      const href = mark.attrs?.href;
      return !(mark.type === "link" && typeof href === "string" && href.startsWith("/uploads/notion-import/") &&
        href.endsWith(".pdf") && mediaIdFromPath(href.slice(9)) === mediaId);
    });
    return { ...node, attrs, marks, content: node.content?.flatMap((child) => remove(child) ?? []) };
  }

  for (const id of ids) {
    const post = await findPost(tx, id);
    const contentJson = remove(validatedContent(post.contentJson)) ?? emptyDocument;
    await savePost(tx, actor, post, {
      contentJson,
      ...(post.coverMediaId === mediaId ? { coverMediaId: null, coverAlt: null } : {}),
    }, "update", details);
  }
}


export async function checkPermalink(value: string, currentId?: string) {
  return slugAvailable(getDb(), value, currentId);
}

export async function linkTranslations(
  token: string | undefined, data: { id: string; otherId: string; version: number }, details: RequestDetails,
) {
  return securityTransaction(async (tx) => {
    const actor = await requireSession(token, tx);
    const post = await findPost(tx, data.id);
    const other = await findPost(tx, data.otherId);
    requirePostUpdate(actor, post.authorId);
    requirePostUpdate(actor, other.authorId);
    assertEditable(post, data.version);
    if (other.deletedAt || post.language === other.language) throw invalid("TRANSLATION_LANGUAGE");
    if (post.translationGroupId && other.translationGroupId && post.translationGroupId !== other.translationGroupId) {
      throw conflict("TRANSLATION_EXISTS");
    }
    const group = post.translationGroupId ?? other.translationGroupId ?? post.id;
    await checkTranslation(tx, group, post.language, post.id);
    await checkTranslation(tx, group, other.language, other.id);
    if (post.translationGroupId === group && other.translationGroupId === group) return post;
    const [updated] = await tx.update(posts).set({ translationGroupId: group, version: post.version + 1 })
      .where(eq(posts.id, post.id)).returning();
    if (other.translationGroupId !== group) {
      const [linked] = await tx.update(posts).set({ translationGroupId: group, version: other.version + 1 }).where(eq(posts.id, other.id)).returning();
      await revision(tx, linked, actor.id, "update");
    }
    for (const item of [updated, other]) {
      if (item.status === "published" && !item.deletedAt) await invalidatePublic(tx, await articlePaths(tx, item));
    }
    await revision(tx, updated, actor.id, "update");
    await articleAudit(tx, "post.translation_linked", details, actor, post.id, updated.version);
    return updated;
  });
}

export async function translationPartner(actor: Actor, post: Pick<Post, "translationGroupId" | "language">) {
  if (!post.translationGroupId) return;
  const [other] = await getDb().select({ id: posts.id, title: posts.title }).from(posts).where(and(
    eq(posts.translationGroupId, post.translationGroupId), sql`${posts.language} <> ${post.language}`, isNull(posts.deletedAt),
    hasPermission(actor, "post:read") ? undefined : eq(posts.authorId, actor.id),
  ));
  return other;
}

type ImportDraft = {
  file: string; title: string; tags: string[]; category?: string; publishedAt?: Date;
  build: (permalinks: ReadonlyMap<string, string>) => JSONContent;
};

export async function commitImportDrafts(
  tx: Transaction, authorId: string, drafts: ImportDraft[], warning: (file: string, message: string) => void,
  fallbackPermalink = "artikel-notion",
) {
  const [account] = await tx.select({ active: users.isActive, superAdmin: users.isSuperAdmin })
    .from(users).where(eq(users.id, authorId));
  const [grant] = await tx.select({ id: userPermissions.userId }).from(userPermissions)
    .where(and(eq(userPermissions.userId, authorId), eq(userPermissions.permission, "notion:import")));
  if (!account?.active || (!account.superAdmin && !grant)) throw forbidden("notion:import");

  const planned = [];
  const permalinks = new Map<string, string>();
  const reserved = new Set<string>();
  for (const draft of drafts) {
    const preferred = slugify(draft.title).slice(0, 80).replace(/-+$/, "") || fallbackPermalink;
    let permalink = preferred;
    for (let index = 2; reserved.has(permalink) || !await slugAvailable(tx, permalink); index++) {
      permalink = preferred.slice(0, 79 - String(index).length).replace(/-+$/, "") + "-" + index;
    }
    reserved.add(permalink);
    permalinks.set(draft.file, permalink);
    planned.push({ draft, permalink });
  }

  const allCategories = await tx.select().from(categories);
  const created: { id: string; title: string; permalink: string }[] = [];
  for (const { draft, permalink } of planned) {
    const normalized = draft.category?.trim().toLowerCase();
    const categoryId = normalized ? allCategories.find((category) =>
      category.name.toLowerCase() === normalized || category.slug === slugify(normalized))?.id : undefined;
    if (normalized && !categoryId) warning(draft.file, "Kategori tidak ditemukan: " + draft.category);
    let result;
    let document = draft.build(permalinks);
    try {
      result = await prepareContent(tx, validatedContent(document), {}, false);
    } catch (error) {
      if (!(error instanceof AuthError) || !["INVALID_DOCUMENT"].includes(error.body.error)) throw error;
      warning(draft.file, "Struktur blok tidak didukung. Isi disimpan sebagai teks.");
      const plain = (node: JSONContent): string => node.text ?? node.content?.map(plain).join(" ") ?? "";
      const text = plain(document).slice(0, 500_000);
      document = { type: "doc", content: [{ type: "paragraph", ...(text && { content: [{ type: "text", text }] }) }] };
      result = await prepareContent(tx, document, {}, false);
    }
    const [post] = await tx.insert(posts).values({
      ...result.rendered, authorId, title: draft.title, permalink, categoryId,
      status: "draft", publishedAt: draft.publishedAt,
    }).returning();
    if (draft.tags.length) await syncTags(tx, post.id, draft.tags.map((name) => ({ name })));
    await syncMedia(tx, post.id, result.ids);
    await revision(tx, post, authorId, "import");
    created.push({ id: post.id, title: post.title, permalink });
  }
  return created;
}
