import type { JSONContent } from "@tiptap/core";
import { z } from "zod";

export const slugSyntax = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const slug = z.string().max(80).regex(slugSyntax);
const uuid = z.uuid();
const text = (limit: number) => z.string().trim().max(limit);
export const versionInput = z.object({ version: z.number().int().positive() });

export const articleDocument = z.custom<JSONContent>((value) => {
  const todo = [{ value, depth: 0 }];
  let count = 0;
  let textSize = 0;
  while (todo.length) {
    const item = todo.pop()!;
    if (!item.value || typeof item.value !== "object" || item.depth > 32 || ++count > 10_000) return false;
    const node = item.value as Record<string, unknown>;
    if (typeof node.type !== "string" || (item.depth === 0 && node.type !== "doc")) return false;
    if (node.text !== undefined && typeof node.text !== "string") return false;
    if (typeof node.text === "string" && (textSize += node.text.length) > 500_000) return false;
    if (node.attrs !== undefined && (!node.attrs || typeof node.attrs !== "object" || Array.isArray(node.attrs))) return false;
    if (node.marks !== undefined && (!Array.isArray(node.marks) || node.marks.length > 20)) return false;
    if (node.content !== undefined) {
      if (!Array.isArray(node.content) || node.content.length > 10_000) return false;
      for (const child of node.content) todo.push({ value: child, depth: item.depth + 1 });
    }
  }
  return true;
});

export const status = z.enum(["draft", "scheduled", "published", "archived"]);
const tag = z.union([z.object({ id: uuid }), z.object({ name: text(60).min(1) })]);
const fields = z.object({
  title: text(255).min(1),
  permalink: slug,
  permalinkMode: z.enum(["automatic", "custom"]),
  language: z.enum(["id", "en"]),
  contentJson: articleDocument,
  categoryId: uuid.nullable(),
  seriesId: uuid.nullable(),
  seriesOrder: z.number().int().positive().max(32767).nullable(),
  tags: z.array(tag).max(10),
  translationGroupId: uuid.nullable(),
  coverMediaId: uuid.nullable(),
  coverAlt: text(500).nullable(),
  seoTitle: text(255).nullable(),
  metaDescription: text(320).nullable(),
  canonicalUrl: z.url({ protocol: /^https?$/ }).max(2048).nullable(),
  noindex: z.boolean(),
  isFeatured: z.boolean(),
  commentMode: z.enum(["allow", "disallow_show", "disallow_hide"]),
  authorId: uuid,
});
export const createPostInput = fields.partial().required({ title: true }).omit({ authorId: true }).extend({ draftId: uuid.optional() });
export const updatePostInput = fields.partial().extend({
  ...versionInput.shape,
  reason: z.enum(["update", "autosave"]).default("update"),
});
export const publishInput = versionInput.extend({ publishedAt: z.iso.datetime({ offset: true }).optional() });
export const scheduleInput = versionInput.extend({ publishedAt: z.iso.datetime({ offset: true }) });
const page = z.coerce.number().int().positive().max(10_000).default(1);
const limit = z.coerce.number().int().positive().max(100).default(20);
export const postListInput = z.object({
  page, limit, status: status.optional(), trash: z.enum(["true", "false"]).default("false"),
  sort: z.enum(["recent", "oldest", "title", "title-desc"]).default("recent"),
  q: text(100).optional(), permalink: slug.optional(), categoryId: uuid.optional(), tagId: uuid.optional(), seriesId: uuid.optional(),
  authorId: uuid.optional(), language: z.enum(["id", "en"]).optional(),
});
export const revisionListInput = z.object({ before: z.coerce.number().int().positive().max(2_147_483_647).optional() });
export const deletePostInput = z.object({ permanent: z.enum(["true", "false"]).default("false") });
export const taxonomyKinds = z.enum(["categories", "tags", "series"]);
export type TaxonomyKind = z.infer<typeof taxonomyKinds>;
export const taxonomyWorkspaceQuery = z.object({
  tab: taxonomyKinds.catch("categories"),
  q: z.string().trim().max(100).catch(""),
  sort: z.enum(["name", "name-desc", "slug", "position"]).catch("name"),
});
export type TaxonomySort = z.infer<typeof taxonomyWorkspaceQuery>["sort"];
export const taxonomyInput = {
  categories: z.object({ name: text(100).min(1), slug: slug.optional(), description: text(2000).nullable().optional(),
    sortOrder: z.number().int().min(-32768).max(32767).optional() }),
  tags: z.object({ name: text(60).min(1), slug: slug.optional() }),
  series: z.object({ title: text(150).min(1), slug: slug.optional(), description: text(2000).nullable().optional() }),
};
export const taxonomyListInput = z.object({ q: text(100).optional(), limit });

export const taxonomyPresetInput = z.object({ preset: z.literal("it") });
