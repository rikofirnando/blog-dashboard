import { z } from "zod";

export const uploadLimit = 95_000_000;
export const mediaPageLimit = 50;
export const uploadName = z.string().trim().min(1).max(255).regex(/^[^\u0000-\u001f\u007f/\\]+$/u);
export const mediaSortOptions = [
  ["latest", "Terbaru"], ["oldest", "Terlama"], ["name", "Nama A–Z"], ["name-desc", "Nama Z–A"],
  ["largest", "Ukuran Terbesar"], ["smallest", "Ukuran Terkecil"],
] as const;
export const mediaListInput = z.object({
  pdf: z.literal("true").optional(),
  total: z.literal("true").optional(),
  summary: z.literal("true").optional(),
  limit: z.coerce.number().int().min(1).max(mediaPageLimit).default(20),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  sort: z.enum(mediaSortOptions.map(([value]) => value)).default("latest"),
  kind: z.enum(["image", "cover", "video", "audio", "file"]).optional(),
  q: z.string().trim().max(100).optional(),
  trash: z.enum(["true", "false"]).optional(),
  orphan: z.enum(["true", "false"]).default("false"),
});
export const mediaDeleteInput = z.object({ force: z.enum(["true", "false"]).default("false") });
export const mediaUpdateInput = z.object({ altText: z.string().trim().max(250).nullable().optional(), originalName: uploadName.optional() });
export const tusLength = z.number().int().min(1).max(uploadLimit);
export const tusUploadKey = z.string().regex(/^[a-f0-9-]{36}--[a-f0-9-]{36}$/);
export const resumeUploadInput = z.object({ uploadId: tusUploadKey });

export const mediaBatchInput = z.object({
  ids: z.array(z.uuid()).min(1).max(100).transform((ids) => [...new Set(ids)]),
  action: z.enum(["trash", "restore", "delete"]),
  force: z.boolean().optional(),
});
