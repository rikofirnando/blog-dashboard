import { z } from "zod";
import { fingerprintInput } from "./public-engagement";

export const feedbackCategories = ["Tampilan & Desain", "Fitur Blog", "Artikel & Konten", "Laporan Bug", "Lainnya"] as const;
export const bannerSlots = {
  top: ["Atas", "970 × 90 px / 728 × 90 px"],
  middle: ["Tengah", "728 × 90 px / 800 × 120 px"],
  bottom: ["Bawah", "970 × 90 px / 728 × 90 px"],
  right: ["Kanan (desktop)", "300 × 250 px / 300 × 600 px"],
} as const;
export const slotInput = z.enum(["top", "middle", "bottom", "right"]);
export const adPositions = z.array(slotInput).min(1).max(4).refine((values) => new Set(values).size === values.length);
export function readAdPositions(positions: string[] | null | undefined, category?: string) {
  return adPositions.safeParse(positions).data ?? adPositions.safeParse([category]).data ?? [];
}
export const submissionKind = z.enum(["feedback", "ad_request"]);
export const challengeQuery = z.object({ kind: submissionKind, fingerprint: fingerprintInput });
const clean = (max: number, min: number, multiline = false) => z.string().max(max)
  .transform((value) => value.normalize("NFKC").replace(/[\p{Cc}\p{Cf}<>]/gu, (char) =>
    multiline && (char === "\n" || char === "\t") ? char : "").trim())
  .pipe(z.string().min(min).max(max));
export const submissionLimits = {
  name: { min: 2, max: 120 }, email: 254, phone: 30, body: { min: 10, max: 4000 },
} as const;
const base = z.object({
  name: clean(submissionLimits.name.max, submissionLimits.name.min), email: z.email().max(submissionLimits.email),
  body: clean(submissionLimits.body.max, submissionLimits.body.min, true),
  company: z.literal(""), fingerprint: fingerprintInput,
  challenge: z.string().regex(/^\d{13}\.[a-f0-9]{24}\.[a-f0-9]{64}$/),
  proof: z.string().regex(/^\d{1,7}$/),
});
export const publicSubmissionInput = z.discriminatedUnion("kind", [
  base.extend({ kind: z.literal("feedback"), category: z.enum(feedbackCategories) }),
  base.extend({ kind: z.literal("ad_request"), positions: adPositions.optional(), category: slotInput.optional(), phone: z.string().trim().max(submissionLimits.phone)
    .transform((phone) => phone.replace(/[ .()-]/g, "").replace(/^\+/, "").replace(/^0/, "62"))
    .pipe(z.string().regex(/^[1-9]\d{7,14}$/)) }).refine((value) => !!(value.positions || value.category), { path: ["positions"] }),
]);

export const inboxInput = z.discriminatedUnion("action", [
  z.object({ action: z.literal("status"), id: z.uuid(), status: z.enum(["new", "replied", "archived", "approved", "rejected"]) }),
  z.object({ action: z.literal("confirm-reply"), id: z.uuid(), replyId: z.uuid() }),
  z.object({ action: z.literal("reply"), id: z.uuid(), replyId: z.uuid(), channel: z.enum(["email", "whatsapp"]), body: clean(4000, 3, true) }),
]);

export const deliverySettingsInput = z.object({
  email: z.union([z.email().max(254), z.literal("")]),
  telegramChat: z.string().trim().regex(/^(?:|-?\d{1,20})$/),
  telegramToken: z.string().trim().regex(/^(?:|\d{5,20}:[a-zA-Z0-9_-]{20,100})$/),
  whatsappPhone: z.string().trim().regex(/^(?:|[1-9]\d{7,14})$/),
  whatsappSender: z.string().trim().regex(/^(?:|\d{5,25})$/),
  whatsappTemplate: z.string().trim().regex(/^[a-z0-9_]{0,100}$/),
  whatsappToken: z.string().trim().regex(/^[A-Za-z0-9._-]{0,2048}$/),
  clearTelegram: z.literal("on").optional(),
  clearWhatsApp: z.literal("on").optional(),
});

export const inboxQuery = z.object({
  focus: z.uuid().optional(),
  page: z.coerce.number().int().min(1).max(100000).default(1),
});
