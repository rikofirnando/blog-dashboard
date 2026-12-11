import { createHmac, timingSafeEqual } from "node:crypto";
import { and, eq, inArray, isNull } from "drizzle-orm";
import type { z } from "zod";
import { getDb } from "../../db/client";
import { categories, media, posts } from "../../db/schema";
import { mediaUrl } from "../../lib/media-path";
import { previewToken, type previewInput, type PreviewArticle } from "../../lib/preview-input";
import { hasPermission, requireSession } from "../auth/session";
import { AuthError } from "../auth/errors";
import { renderArticle } from "../render/article";
import { presentArticleHtml } from "../render/article-presentation";
import { normalizeArticle } from "../render/normalize";
import { emailBody } from "../render/email";
import { getPost } from "./posts";
import { requirePostRead } from "./post-authorization";

const weekMs = 7 * 86_400_000;
const missing = () => new AuthError(404, { error: "PREVIEW_NOT_FOUND" });

async function activePost(id: string) {
  const [post] = await getDb().select().from(posts).where(and(eq(posts.id, id), isNull(posts.deletedAt)));
  if (!post) throw missing();
  return post;
}

function signature(body: string) {
  const secret = process.env.AUTH_SECRET;
  if (!secret || Buffer.byteLength(secret) < 32) throw new Error("Invalid AUTH_SECRET");
  return createHmac("sha256", secret).update("article-preview:v1:" + body).digest();
}

export function signPreview(id: string, now = Date.now()) {
  const body = Buffer.from(id + ":" + (now + weekMs)).toString("base64url");
  return body + "." + signature(body).toString("base64url");
}

export function readPreview(token: string, now = Date.now()) {
  if (!previewToken.safeParse(token).success) return;
  const [body, signed] = token.split(".");
  const expected = signature(body);
  const actual = Buffer.from(signed, "base64url");
  if (actual.length !== expected.length || actual.toString("base64url") !== signed || !timingSafeEqual(actual, expected)) return;
  const value = Buffer.from(body, "base64url").toString();
  const payload = /^([\da-f-]{36}):(\d{13})$/.exec(value);
  if (!payload || Number(payload[2]) <= now) return;
  return payload[1];
}

export async function projectPreview(data: z.infer<typeof previewInput>): Promise<PreviewArticle> {
  const normalized = normalizeArticle(data.contentJson);
  const ids = [...new Set([...normalized.media.keys(), ...(data.coverMediaId ? [data.coverMediaId] : [])])];
  const db = getDb();
  const [assets, [category]] = await Promise.all([
    ids.length ? db.select().from(media).where(and(inArray(media.id, ids), eq(media.status, "ready"))) : [],
    data.categoryId ? db.select({ name: categories.name }).from(categories).where(eq(categories.id, data.categoryId)) : [],
  ]);
  const mapped = new Map(assets.map((item) => [item.id, item]));
  const rendered = await renderArticle(normalized.content, mapped, data.metaDescription);
  const coverRow = data.coverMediaId ? mapped.get(data.coverMediaId) : undefined;
  const coverUrl = coverRow?.kind === "image" ? mediaUrl(coverRow.storagePath) : undefined;
  const url = new URL(data.permalink ? "/p/" + data.permalink : "/", process.env.APP_URL).href;
  const title = data.title || (data.language === "id" ? "Tanpa judul" : "Untitled");
  const cover = coverUrl && coverRow ? { url: coverUrl, alt: data.coverAlt ?? "", width: coverRow.width, height: coverRow.height } : undefined;
  return {
    title, language: data.language, html: await presentArticleHtml(rendered.contentHtml, data.uiLanguage ?? data.language), readingMinutes: rendered.readingMinutes, cover,
    emailHtml: emailBody(rendered.contentHtml, url, data.uiLanguage ?? data.language, coverUrl),
    emailDarkHtml: emailBody(rendered.contentHtml, url, data.uiLanguage ?? data.language, coverUrl, true),
    seoTitle: data.seoTitle || title, category: category?.name, description: data.metaDescription || rendered.excerpt, url,
  };
}

export async function editorPreview(token: string | undefined, input: z.infer<typeof previewInput>) {
  const actor = await requireSession(token);
  if (input.id) requirePostRead(actor, (await activePost(input.id)).authorId);
  else if (!hasPermission(actor, "post:create")) throw missing();
  return projectPreview(input);
}

export async function issuePreview(token: string | undefined, id: string) {
  const actor = await requireSession(token);
  requirePostRead(actor, (await activePost(id)).authorId);
  return new URL("/preview/" + signPreview(id), process.env.APP_URL).href;
}

function projectSavedPost(post: typeof posts.$inferSelect) {
  return projectPreview({
    id: post.id, title: post.title, permalink: post.permalink, language: post.language === "en" ? "en" : "id",
    contentJson: post.contentJson as z.infer<typeof previewInput>["contentJson"], coverMediaId: post.coverMediaId,
    coverAlt: post.coverAlt, categoryId: post.categoryId, seoTitle: post.seoTitle, metaDescription: post.metaDescription,
  });
}

export async function savedPreview(token: string | undefined, id: string) {
  return projectSavedPost(await getPost(await requireSession(token), id));
}

export async function sharedPreview(token: string) {
  const id = readPreview(token);
  if (!id) return;
  try {
    return await projectSavedPost(await activePost(id));
  } catch (error) {
    if (error instanceof AuthError && error.status === 404) return;
    throw error;
  }
}
