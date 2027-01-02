import { z } from "zod";
import { status } from "./article-input";

const bucket = z.string().regex(/^(?:0[1-9]|1[0-2]|20\d{2}(?:-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01]))?)$/);
export const statsFilter = z.object({
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  range: z.enum(["7", "30", "90", "month", "year", "all", "custom"]).optional(),
  category: z.union([z.uuid(), z.literal("uncategorized")]).optional(),
  detailCategory: z.string().max(850).optional(),
  detailStatus: status.optional(),
  article: z.uuid().optional(),
  hour: z.string().regex(/^[1-7]-(?:[01][0-9]|2[0-3])$/).optional(),
  year: z.string().regex(/^20\d{2}$/).optional(),
  month: z.string().regex(/^(0[1-9]|1[0-2])$/).optional(),
  status: status.optional(),
  bucket: bucket.optional(),
  publishedIn: bucket.optional(),
  metric: z.enum(["views", "readers", "posts"]).optional(),
  q: z.string().trim().max(100).optional(),
  sort: z.enum(["date", "date-asc", "views", "views-asc", "readers", "readers-asc"]).optional(),
  page: z.string().max(24).optional(),
});
