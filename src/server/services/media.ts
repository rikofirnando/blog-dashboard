import { randomUUID } from "node:crypto";
import { open, stat } from "node:fs/promises";
import { and, asc, count, desc, eq, ilike, isNull, isNotNull, lte, or, sql } from "drizzle-orm";
import type { z } from "zod";
import { getDb } from "../../db/client";
import { media, postMedia, posts, users } from "../../db/schema";
import { uploadLimit, uploadName, type mediaListInput, type mediaBatchInput, type mediaUpdateInput } from "../../lib/media-input";
import { imageUploadExtension, mediaAssetPattern, mediaIdFromPath, mediaUrl } from "../../lib/media-path";
import { enqueue, jobNames } from "../../worker/queues";
import { classify, prepareStorage, removeStage, stagePath, storagePathFor } from "../../worker/storage";
import { AuthError, conflict } from "../auth/errors";
import { hasPermission, requirePermission, type Actor } from "../auth/session";
import { detachMediaFromPosts } from "./posts";
import { audit, securityTransaction, type RequestDetails, type Transaction } from "./security";

type MediaRow = typeof media.$inferSelect;
const missing = () => new AuthError(404, { error: "MEDIA_NOT_FOUND" });

export function mediaDto(row: MediaRow) {
  return {
    ...row, uploadKey: undefined, sizeBytes: Number(row.sizeBytes),
    url: row.status === "ready" ? mediaUrl(row.storagePath) : undefined,
    posterUrl: row.status === "ready" && row.posterPath ? mediaUrl(row.posterPath) : undefined,
    orphan: !!row.unreferencedAt && Date.now() - +row.unreferencedAt > 30 * 86_400_000,
  };
}

const unused = sql`NOT EXISTS (SELECT 1 FROM ${postMedia} WHERE ${postMedia.mediaId} = ${media.id})
  AND NOT EXISTS (SELECT 1 FROM ${posts} WHERE ${posts.coverMediaId} = ${media.id})`;

const isCover = sql<boolean>`EXISTS (SELECT 1 FROM ${posts} WHERE ${posts.coverMediaId} = ${media.id} AND ${posts.deletedAt} IS NULL)`;

function mediaFilter(filter: z.infer<typeof mediaListInput>) {
  return and(
    filter.trash === "true" ? isNotNull(media.deletedAt) : isNull(media.deletedAt),
    filter.kind === "cover" ? and(eq(media.kind, "image"), isCover) : filter.kind ? eq(media.kind, filter.kind) : undefined,
    filter.pdf ? eq(media.mimeType, "application/pdf") : undefined,
    filter.orphan === "true" ? and(unused, lte(media.unreferencedAt, sql`now() - interval '30 days'`)) : undefined,
    filter.q ? or(ilike(media.originalName, "%" + filter.q + "%"), ilike(media.altText, "%" + filter.q + "%")) : undefined,
  );
}
export async function countMedia(filter: z.infer<typeof mediaListInput>) {
  return getDb().$count(media, mediaFilter(filter));
}

export function mediaTotals(trash: boolean) {
  return getDb().select({ kind: media.kind, count: count(), bytes: sql<number>`coalesce(sum(${media.sizeBytes}), 0)`.mapWith(Number) })
    .from(media).where(trash ? isNotNull(media.deletedAt) : isNull(media.deletedAt)).groupBy(media.kind);
}

export async function listMedia(filter: z.infer<typeof mediaListInput>) {
  const order = {
    latest: desc(media.createdAt), oldest: asc(media.createdAt),
    name: sql`lower(${media.originalName}) ASC NULLS LAST`, "name-desc": sql`lower(${media.originalName}) DESC NULLS LAST`,
    largest: desc(media.sizeBytes), smallest: asc(media.sizeBytes),
  };
  const results = await getDb().select({ row: media, uploader: users.name, isCover }).from(media)
    .leftJoin(users, eq(media.uploaderId, users.id)).where(mediaFilter(filter))
    .orderBy(order[filter.sort], media.id).limit(filter.limit).offset((filter.page - 1) * filter.limit);
  return results.map(({ row, uploader, isCover }) => ({ ...mediaDto(row), uploader, isCover }));
}

export async function getMedia(actor: Actor, id: string) {
  const db = getDb();
  const [entry] = await db.select({ row: media, uploader: users.name }).from(media)
    .leftJoin(users, eq(media.uploaderId, users.id)).where(eq(media.id, id));
  if (!entry) throw missing();
  const { row, uploader } = entry;
  const usage = await db.select({ id: posts.id, title: posts.title }).from(posts).where(and(
    hasPermission(actor, "post:read") ? undefined : eq(posts.authorId, actor.id),
    sql`(EXISTS (SELECT 1 FROM ${postMedia} WHERE ${postMedia.postId} = ${posts.id}
      AND ${postMedia.mediaId} = ${id}) OR ${posts.coverMediaId} = ${id})`,
  ));
  if (row.deletedAt && !usage.length && !hasPermission(actor, "media:delete")) throw missing();
  return { ...mediaDto(row), usage, uploader };
}

const uploadTimestamp = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Jakarta", dateStyle: "short", timeStyle: "medium",
});

export async function registerMedia(
  token: string | undefined, id: string, key: string, filename: string | undefined, details: RequestDetails,
) {
  const actor = await requirePermission("media:upload", token);
  const [existing] = await getDb().select().from(media).where(and(eq(media.id, id), eq(media.uploaderId, actor.id)));
  if (existing) return mediaDto(existing);
  const uploadedAt = new Date();
  const file = stagePath(key);
  const size = (await stat(file)).size;
  const format = await classify(file, size, actor.isSuperAdmin, false, filename);

  return securityTransaction(async (tx) => {
    const current = await requirePermission("media:upload", token, tx);
    if (format.mime === "image/svg+xml" && !current.isSuperAdmin) {
      throw new AuthError(415, { error: "SVG_REQUIRES_SUPER_ADMIN" });
    }
    const [registered] = await tx.select().from(media).where(and(eq(media.id, id), eq(media.uploaderId, current.id)));
    if (registered) return mediaDto(registered);
    let originalName = uploadName.safeParse(filename).data;
    let storagePath = storagePathFor(id, uploadedAt, format.extension);
    if (format.kind === "image" || format.kind === "video") {
      const suppliedExtension = /\.([a-z]+)$/i.exec(originalName ?? "")?.[1].toLowerCase() ?? "";
      const extension = format.kind === "video" ? format.extension
        : imageUploadExtension.test(suppliedExtension) ? suppliedExtension : format.originalExtension;
      const timestamp = uploadTimestamp.format(uploadedAt).replace(" ", "_").replaceAll(":", "-");
      const basename = format.kind + "_" + timestamp;
      originalName = `${basename}.${extension}`;
      // The registration transaction serializes name assignment across upload requests.
      for (let suffix = 2; (await tx.select({ id: media.id }).from(media).where(eq(media.originalName, originalName)).limit(1)).length; suffix++) {
        originalName = `${basename}_${suffix}.${extension}`;
      }
      storagePath = `${timestamp.slice(0, 7).replace("-", "/")}/${id}/${originalName}`;
    }
    const [created] = await tx.insert(media).values({
      id, uploaderId: current.id, kind: format.kind, uploadKey: key,
      originalName, mimeType: format.mime, sizeBytes: BigInt(size), storagePath, status: "pending",
    }).returning();
    await enqueue(tx, jobNames.media, { id });
    await audit(tx, "media.queued", details, current.id, id, { kind: format.kind }, "media");
    return mediaDto(created);
  });
}

export async function storeDirectUpload(
  token: string | undefined, stream: ReadableStream<Uint8Array>, filename: string | undefined, details: RequestDetails,
) {
  const id = randomUUID();
  const key = "raw-" + id;
  await prepareStorage();
  const file = await open(stagePath(key), "wx", 0o600);
  const reader = stream.getReader();
  let length = 0;
  try {
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        length += value.byteLength;
        if (length > uploadLimit) {
          await reader.cancel();
          throw new AuthError(413, { error: "UPLOAD_TOO_LARGE" });
        }
        await file.writeFile(value);
      }
    } finally {
      reader.releaseLock();
      await file.close();
    }
    return await registerMedia(token, id, key, filename, details);
  } catch (error) {
    // If the transaction outcome was ambiguous, the committed row owns the stage.
    const [saved] = await getDb().select({ id: media.id }).from(media).where(eq(media.id, id));
    if (!saved) await removeStage(key);
    throw error;
  }
}

export async function editMedia(token: string | undefined, id: string, data: z.infer<typeof mediaUpdateInput>, details: RequestDetails) {
  return securityTransaction(async (tx) => {
    const actor = await requirePermission("media:upload", token, tx);
    const [row] = await tx.select().from(media).where(eq(media.id, id));
    if (!row || row.deletedAt) throw missing();
    if (!actor.isSuperAdmin && row.uploaderId !== actor.id) {
      throw new AuthError(403, { error: "FORBIDDEN", required: "media:upload" });
    }
    if (data.altText === undefined && data.originalName === undefined) return mediaDto(row);
    const [updated] = await tx.update(media).set(data).where(eq(media.id, id)).returning();
    await audit(tx, "media.updated", details, actor.id, id, {}, "media");
    return mediaDto(updated);
  });
}

function requireMediaOwner(actor: Actor, row: MediaRow) {
  if (!actor.isSuperAdmin && row.uploaderId !== actor.id) {
    throw new AuthError(403, { error: "FORBIDDEN", required: "media:delete" });
  }
}

function assetPaths(row: MediaRow) {
  const entries = row.variants && typeof row.variants === "object" ? Object.values(row.variants) : [];
  return [row.storagePath, row.posterPath, ...entries]
    .filter((path): path is string => typeof path === "string" && mediaAssetPattern.test(path));
}

async function permanentlyDeleteMedia(tx: Transaction, actor: Actor, row: MediaRow, force: boolean, details: RequestDetails) {
  const id = row.id;
  const [inUse] = await tx.select({ id: media.id }).from(media).where(and(eq(media.id, id), sql`NOT (${unused})`));
  if (inUse && !(force && actor.isSuperAdmin)) throw conflict("MEDIA_IN_USE");
  if (row.status === "pending") throw conflict("MEDIA_NOT_READY");
  if (inUse) await detachMediaFromPosts(tx, actor, id, details);
  await tx.delete(media).where(eq(media.id, id));
  await enqueue(tx, jobNames.remove, { paths: assetPaths(row), uploadKey: row.uploadKey });
  await audit(tx, "media.deleted", details, actor.id, id, { force }, "media");
}

export async function deleteMedia(token: string | undefined, id: string, force: boolean, details: RequestDetails) {
  return securityTransaction(async (tx) => {
    const actor = await requirePermission("media:delete", token, tx);
    const [row] = await tx.select().from(media).where(eq(media.id, id));
    if (!row) throw missing();
    requireMediaOwner(actor, row);
    await permanentlyDeleteMedia(tx, actor, row, force, details);
  });
}

export async function batchMedia(token: string | undefined, data: z.infer<typeof mediaBatchInput>, details: RequestDetails) {
  const actor = await requirePermission("media:delete", token);
  if (data.force && !actor.isSuperAdmin) throw new AuthError(403, { error: "FORBIDDEN" });
  const failed: { id: string; error: string }[] = [];
  for (const id of data.ids) {
    try {
      await securityTransaction(async (tx) => {
        const current = await requirePermission("media:delete", token, tx);
        const [row] = await tx.select().from(media).where(and(eq(media.id, id),
          current.isSuperAdmin ? undefined : eq(media.uploaderId, current.id)));
        if (!row) throw missing();
        if (data.action === "delete") {
          if (!row.deletedAt) throw conflict("MEDIA_TRASH_REQUIRED");
          await permanentlyDeleteMedia(tx, current, row, !!data.force, details);
        } else if (Boolean(row.deletedAt) !== (data.action === "trash")) {
          await tx.update(media).set({ deletedAt: data.action === "trash" ? new Date() : null }).where(eq(media.id, id));
          await audit(tx, "media." + data.action, details, current.id, id, {}, "media");
        }
      });
    } catch (error) {
      if (!(error instanceof AuthError) || error.status === 401 || error.status === 403) throw error;
      failed.push({ id, error: error.body.error });
    }
  }
  return { failed };
}

export async function publishedAsset(relative: string) {
  if (!mediaAssetPattern.test(relative)) return;
  const id = mediaIdFromPath(relative)!;
  const [row] = await getDb().select().from(media).where(and(eq(media.id, id), eq(media.status, "ready")));
  if (!row || !assetPaths(row).includes(relative)) return;
  if (row.kind === "audio") return row.mimeType === "audio/x-m4a" ? "audio/mp4" : row.mimeType;
  if (row.kind === "image") return "image/webp";
  return relative.endsWith(".webp") ? "image/webp" : row.mimeType;
}
