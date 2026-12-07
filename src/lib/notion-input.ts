import { z } from "zod";
import { tusUploadKey, uploadName } from "./media-input";

export const notionId = z.uuid();
export const notionFileAccept = ".zip,.md,.markdown,.html,.htm";
export const notionFilesLimit = 32;
export const notionPageLimit = 1_000_000;
export const notionFileName = uploadName.regex(/\.(?:zip|md|markdown|html?)$/i);
export const isNotionArchive = (name: string) => /\.zip$/i.test(name);
export const notionSource = z.union([
  z.array(notionFileName).transform((names) => ({ names, separateArchives: false })),
  z.object({ names: z.array(notionFileName), separateArchives: z.boolean() }),
]);
export const notionPartName = (index: number, name: string) => index + (isNotionArchive(name) ? ".zip" : ".page");
export const notionJobInput = z.union([
  z.object({ jobId: notionId.optional(), separateArchives: z.boolean().default(false), uploads: z.array(tusUploadKey).min(1).max(notionFilesLimit)
    .refine((values) => new Set(values).size === values.length) }),
  z.object({ jobId: notionId.optional(), reimportId: notionId }),
]);
export const notionReport = z.object({
  created: z.array(z.object({ id: z.uuid(), title: z.string(), permalink: z.string() })).default([]),
  warnings: z.array(z.object({ file: z.string(), message: z.string(), line: z.number().optional() })).default([]),
  failedFiles: z.array(z.object({ file: z.string(), message: z.string() })).default([]),
  failedAssets: z.array(z.object({ file: z.string(), message: z.string() })).default([]),
  error: z.string().optional(),
});
export type NotionReport = z.infer<typeof notionReport>;
export const importHistoryInput = z.union([
  z.object({ id: z.uuid() }),
  z.object({ ids: z.array(z.uuid()).min(1).max(50) }),
  z.object({ source: z.enum(["notion", "markdown"]), through: z.iso.datetime() }),
]);
