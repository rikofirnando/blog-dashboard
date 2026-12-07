import { z } from "zod";
import { postListInput } from "./article-input";

export const exportFormats = { md: "Markdown (.md)", html: "HTML (.html)", pdf: "Dokumen PDF (.pdf)" } as const;
const format = z.enum(["md", "html", "pdf"]);
export const exportFilters = postListInput.pick({ q: true, status: true, categoryId: true });
export const exportInput = z.discriminatedUnion("scope", [
  z.object({ scope: z.literal("selected"), format, ids: z.array(z.uuid()).min(1).max(5000) }),
  z.object({ scope: z.literal("matching"), format, filters: exportFilters }),
]);
export type ExportFormat = z.infer<typeof format>;
