import { z } from "zod";
import type { downloadItems, interviewQuestions } from "@/db/schema";

export const externalUrl = z
  .string()
  .trim()
  .max(2048)
  .regex(/^https?:\/\/[^\s\\]+$/i)
  .pipe(z.url({ protocol: /^https?$/ }));
const optionalUrl = externalUrl.nullish();
const required = (length: number) => z.string().trim().min(1).max(length);
const tags = z.array(required(50)).max(25);
const shared = {
  slug: required(160).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  category: required(100),
  isFeatured: z.boolean().optional(),
  status: z.enum(["draft", "published"]).optional(),
  sortOrder: z.int().min(-1000000).max(1000000).optional(),
};
export const markdownInput = z.strictObject({ source: z.string().max(30000) });
export const downloadInput = z.strictObject({
  ...shared,
  title: required(180),
  summary: required(600),
  description: markdownInput.shape.source.nullish(),
  version: required(50).nullish(),
  platformTags: tags.optional(),
  techStack: tags.optional(),
  githubUrl: optionalUrl,
  downloadUrl: optionalUrl,
  demoUrl: optionalUrl,
  docsUrl: optionalUrl,
  coverImageUrl: optionalUrl,
  iconKey: z.enum(["download", "codeBlock", "grid", "articles"]).nullish(),
  license: required(80).nullish(),
});
export const interviewInput = z.strictObject({
  ...shared,
  question: required(600),
  level: z.enum(["junior", "mid", "senior"]),
  shortAnswer: required(1500),
  fullAnswer: required(30000),
  tips: required(3000).nullish(),
  aiNotes: required(3000).nullish(),
  referencesJson: z
    .array(z.strictObject({ label: required(160), url: externalUrl }))
    .max(30)
    .optional(),
  tags: tags.optional(),
});
export const resourceInputs = { downloads: downloadInput, interviews: interviewInput };
export type Kind = keyof typeof resourceInputs;
export type Resource = typeof downloadItems.$inferSelect | typeof interviewQuestions.$inferSelect;
export const titleOf = (item: Resource) => ("title" in item ? item.title : item.question);
