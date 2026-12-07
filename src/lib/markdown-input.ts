import { z } from "zod";

export const markdownFileAccept = ".md,.markdown,.txt";
export const markdownFileName = /^[^/\\\u0000-\u001f]+\.(?:md|markdown|txt)$/i;
export const markdownLimits = { files: 128, fileBytes: 1_000_000, batchBytes: 40_000_000, requestBytes: 90_000_000 };
export const markdownImportInput = z.object({
  batchId: z.uuid(),
  files: z.array(z.object({
    name: z.string().min(4).max(255).regex(markdownFileName),
    source: z.string().min(1).max(markdownLimits.fileBytes).refine((source) => !!source.trim()),
  })).min(1).max(markdownLimits.files).refine((files) => {
    const encoder = new TextEncoder();
    const sizes = files.map(({ source }) => encoder.encode(source).length);
    return sizes.every((size) => size <= markdownLimits.fileBytes) &&
      sizes.reduce((sum, size) => sum + size, 0) <= markdownLimits.batchBytes;
  }),
});

export const markdownImportResult = z.object({
  created: z.array(z.object({ id: z.uuid(), title: z.string(), permalink: z.string() })),
  warnings: z.array(z.object({ file: z.string(), message: z.string() })),
});
export type MarkdownImportResult = z.infer<typeof markdownImportResult>;
