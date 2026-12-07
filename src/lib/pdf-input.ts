import { z } from "zod";
import { mediaUrl } from "./media-path";
import { httpsMediaUrl, videoAlignments } from "./media-url";

export const pdfLinkInput = z.string().trim().max(2048)
  .transform((value) => httpsMediaUrl(value)?.href)
  .pipe(z.string());

export function pdfSource(value: unknown) {
  if (typeof value === "string" && value.startsWith("/uploads/") && value.endsWith(".pdf")) {
    return mediaUrl(value.slice(9));
  }
  return pdfLinkInput.safeParse(value).data;
}

const size = z.enum(["small", "medium", "large"]).catch("medium");
const alignment = z.enum(videoAlignments).catch("center");
export const pdfZoom = z.coerce.number().int().min(50).max(200).catch(100);

export function pdfLayout(attrs: Record<string, unknown>) {
  return { size: size.parse(attrs.size), align: alignment.parse(attrs.align), zoom: pdfZoom.parse(attrs.zoom ?? 100) };
}
