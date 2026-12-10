import { z } from "zod";
import { status } from "./article-input";

export const statsFilter = z.object({
  year: z.string().regex(/^20\d{2}$/).optional(),
  month: z.string().regex(/^(0[1-9]|1[0-2])$/).optional(),
  status: status.optional(),
  bucket: z.string().regex(/^(?:0[1-9]|1[0-2]|20\d{2}(?:-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01]))?)$/).optional(),
});
