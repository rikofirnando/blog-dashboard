import { z } from "zod";

const optionalUrl = z.union([z.literal(""), z.url({ protocol: /^https?$/ }).max(2048)]);
export const creatorSocials = {
  linkedin: "LinkedIn", github: "GitHub", x: "X", instagram: "Instagram", threads: "Threads",
  youtube: "YouTube", telegram: "Telegram", website: "Website", email: "Email publik",
} as const;

export const siteProfileInput = z.object({
  title: z.string().trim().min(1).max(100),
  description: z.string().trim().max(320),
  portfolio: optionalUrl, linkedin: optionalUrl, github: optionalUrl,
  about: z.string().trim().max(3000).default(""),
  x: optionalUrl.default(""), instagram: optionalUrl.default(""), threads: optionalUrl.default(""),
  youtube: optionalUrl.default(""), telegram: optionalUrl.default(""), website: optionalUrl.default(""),
  email: z.union([z.literal(""), z.email().max(254)]).default(""),
});
export const editorLookupInput = z.object({
  permalink: z.string().max(80), postId: z.uuid().optional(),
});
export const translationInput = z.object({ id: z.uuid(), otherId: z.uuid(), version: z.number().int().positive() });
