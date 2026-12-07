import { z } from "zod";
import { articleDocument, slug } from "./article-input";
export const previewInput = z.object({
  id: z.uuid().optional(),
  title: z.string().trim().max(255), permalink: slug.or(z.literal("")),
  language: z.enum(["id", "en"]), uiLanguage: z.enum(["id", "en"]).optional(), contentJson: articleDocument,
  categoryId: z.uuid().nullish(),
  coverMediaId: z.uuid().nullable(), coverAlt: z.string().max(500).nullable(),
  seoTitle: z.string().max(255).nullable(), metaDescription: z.string().max(320).nullable(),
});
export const previewId = z.uuid();
export const previewToken = z.string().max(256).regex(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
export const previewModes = ["desktop", "tablet", "mobile", "email", "social"] as const;
export type PreviewMode = typeof previewModes[number];
export type ArticlePresentation = {
  title: string; language: "id" | "en"; html: string; readingMinutes: number;
  cover?: { url: string; alt: string; width: number | null; height: number | null };
};
export type PreviewArticle = ArticlePresentation & {
  emailHtml: string; emailDarkHtml: string; seoTitle: string; category?: string; description: string; url: string;
};
