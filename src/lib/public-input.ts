import { z } from "zod";
import { commentPreferenceUpdate } from "./comment-settings";
import { slug } from "./article-input";

export const publicLanguage = z.enum(["id", "en"]);
export const pageNumber = z.coerce.number().int().min(1).max(10_000).catch(1);
export const featuredArchive = z.literal("true").optional().catch(undefined);
export const publicSearch = z.string().trim().max(100).catch("");
export const authorSearchScope = z.enum(["author", "all"]).catch("author");
export const publicPostsInput = z.object({
  lang: publicLanguage.optional(),
  limit: z.coerce.number().int().min(1).max(10).default(3),
});
export const commentStatus = z.enum(["pending", "approved", "hidden", "spam", "rejected"]);
export const moderationQuery = z.object({
  focus: z.uuid().optional(),
  status: commentStatus.or(z.literal("all")).default("pending"),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
});
export const commentChallengeQuery = z.object({ post: slug, challenge: z.literal("1").optional() });
export const commentLikeInput = z.object({ post: slug, id: z.uuid(), liked: z.boolean() });
export const publicCommentInput = z.object({
  post: slug, body: z.string().trim().min(1).max(2000), parentId: z.uuid().nullish(),
  name: z.string().trim().max(80).default(""), email: z.string().trim().toLowerCase().pipe(z.email().max(254).or(z.literal(""))).default(""),
  anonymous: z.boolean().default(false), company: z.string().max(255).default(""),
  challenge: z.string().regex(/^\d{13}\.[a-f0-9]{24}\.[a-f0-9]{64}$/),
  proof: z.string().regex(/^\d{1,8}$/).optional(), turnstile: z.string().min(1).max(2048).optional(),
});
export const moderationInput = z.discriminatedUnion("action", [
  z.object({ action: z.literal("status"), ids: z.array(z.uuid()).min(1).max(100), status: commentStatus }),
  z.strictObject({ action: z.literal("delete_all"), confirmation: z.literal("HAPUS"), count: z.number().int().nonnegative() }),
  z.strictObject({ action: z.literal("delete"), ids: z.array(z.uuid()).min(1).max(100) }),
  z.object({ action: z.literal("reply"), id: z.uuid(), body: z.string().trim().min(1).max(2000) }),
  commentPreferenceUpdate,
  z.object({ action: z.literal("reset_settings") }),
]);
export const purgeInput = z.object({ paths: z.array(z.string().regex(/^\/(?!\/)[A-Za-z0-9/_?=&.%-]*$/)).min(1).max(1000) });
