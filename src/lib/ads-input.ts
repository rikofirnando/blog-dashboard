import { z } from "zod";

export const adSlots = { top: "Atas", middle: "Tengah", bottom: "Bawah", right: "Kanan" } as const;
export const adDevices = { desktop: "Desktop", tablet: "Tablet", mobile: "Mobile" } as const;
export const adTargets = { all: "Semua Halaman Publik", article: "Hanya Detail Artikel",
  archive: "Hanya Beranda / Arsip", category: "Kategori Artikel Tertentu" } as const;
const device = z.enum(["desktop", "tablet", "mobile"]);
const dateTime = z.iso.datetime({ offset: true });

const position = z.enum(["top", "middle", "bottom", "right"]);
export const placements = {
  top: "article_top", middle: "article_in_content", bottom: "article_bottom", right: "article_sidebar_right",
} as const;
type Position = keyof typeof placements;
export const sizes = ["auto", "728x90", "970x90", "336x280", "300x600", "300x250", "300x100", "320x100", "320x50", "custom"] as const;
export function defaultSize(slot: Position, mobile: boolean) {
  return mobile ? slot === "top" ? "320x100" : "300x250" : slot === "right" ? "300x600" : "728x90";
}
export function adDimensions(slot: Position, mobile: boolean, preset?: typeof sizes[number], maxWidth?: number, maxHeight?: number) {
  const standard = defaultSize(slot, mobile);
  const [width, height] = (!preset || preset === "custom" || preset === "auto" ? standard : preset).split("x").map(Number);
  if (preset === "custom" || preset === "auto") return { width: maxWidth ?? width!, height: maxHeight ?? height! };
  const scale = Math.min(1, (maxWidth ?? width!) / width!, (maxHeight ?? height!) / height!);
  return { width: Math.round(width! * scale), height: Math.round(height! * scale) };
}
export function creativeSize(slot: Position, mobile: boolean, options: Pick<Partial<AdBanner>, "preset" | "mobilePreset" | "maxWidth" | "maxHeight">) {
  const preset = mobile ? options.mobilePreset : options.preset;
  const independent = preset !== "custom" && (mobile ? options.preset : options.mobilePreset) === "custom";
  return adDimensions(slot, mobile, preset, independent ? undefined : options.maxWidth, independent ? undefined : options.maxHeight);
}

const duration = z.object({
  days: z.number().int().min(0).max(365), hours: z.number().int().min(0).max(23),
  minutes: z.number().int().min(0).max(59),
}).refine(({ days, hours, minutes }) => days + hours + minutes > 0);
const destination = z.url({ protocol: /^https?$/ }).max(2048).refine((value) => {
  const url = URL.parse(value);
  return /^https?:\/\//i.test(value) && !!url && !url.username && !url.password;
});
export const adImage = destination.or(z.string().max(2048).regex(/^\/uploads\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.(?:png|gif|webp|avif|jpe?g|svg)$/i));
const banner = z.object({
  placement: z.enum(Object.values(placements)).optional(),
  kind: z.enum(["image", "promo"]).default("image"), draft: z.boolean().default(false),
  imageUrl: adImage.optional(), mobileImageUrl: adImage.optional(), alt: z.string().trim().max(200).default(""),
  headline: z.string().trim().max(70).default(""), description: z.string().trim().max(160).default(""),
  cta: z.string().trim().max(32).default(""),
  preset: z.enum(sizes).optional(), mobilePreset: z.enum(sizes).optional(),
  maxWidth: z.number().int().min(120).max(1200).optional(),
  maxHeight: z.number().int().min(50).max(900).optional(),
  fit: z.enum(["contain", "cover"]).default("contain"),
  name: z.string().trim().min(1).max(120), url: destination.or(z.literal("")), mediaId: z.uuid().optional(),
  position, duration, enabled: z.boolean(),
  startAt: dateTime.optional(), endAt: dateTime.optional(),
  target: z.enum(["all", "article", "archive", "category"]).default("article"),
  categoryIds: z.array(z.uuid()).max(100).default([]),
  devices: z.record(device, z.boolean()).default({ desktop: true, tablet: false, mobile: false }),
  priority: z.number().int().min(1).max(9999).default(1),
  sponsor: z.boolean().default(false),
  fallback: z.boolean().default(false),
  maxViews: z.number().int().min(0).max(1_000_000_000).default(0),
  maxClicks: z.number().int().min(0).max(1_000_000_000).default(0),
});
export const adPreferences = z.object({
  empty: z.record(position, z.boolean()).default({ top: false, middle: false, bottom: false, right: false }),
  afterParagraph: z.number().int().min(1).max(10000).optional(),
  minParagraphs: z.number().int().min(4).max(10000).default(4),
  rotation: z.enum(["priority", "random", "ctr"]).default("priority"),
  transition: z.enum(["fade", "slide", "none"]).default("fade"),
  pauseOnHover: z.boolean().default(true),
  closeDelay: z.number().int().min(0).max(60).default(1),
  frequencyCap: z.number().int().min(0).max(100).default(0),
  enabled: z.boolean(), slots: z.record(position, z.boolean()),
  interval: z.number().int().min(1).max(300), closeClicks: z.number().int().min(1).max(20),
});
export const storedBanner = banner.extend({ id: z.uuid(), startsAt: dateTime.optional(), expiresAt: dateTime });
const ids = z.array(z.uuid()).min(1).max(100).refine(values => new Set(values).size === values.length);
export const adSettings = adPreferences.extend({
  banners: z.array(storedBanner).max(100),
});
export const adInput = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("settings"), preferences: adPreferences.strict() }),
  z.strictObject({ action: z.literal("save"), id: z.uuid().optional(), banner: z.preprocess(value => {
    if (value && typeof value === "object" && "placement" in value && !("position" in value)) {
      return { ...value, position: Object.entries(placements).find(([, id]) => id === value.placement)?.[0] };
    }
    return value;
  }, banner.strict().refine(({ target, categoryIds, devices, position, placement, kind, mediaId, imageUrl, url, headline, description, cta, preset, mobilePreset, maxWidth, maxHeight }) =>
    (!placement || placement === placements[position]) &&
    (!imageUrl || imageUrl.startsWith("/") || target === "article" || target === "category") &&
    (kind === "promo" ? !!(url && headline && description && cta) : !!(mediaId || imageUrl)) &&
    ((preset !== "custom" && mobilePreset !== "custom") || !!(maxWidth && maxHeight)) &&
    (target !== "category" || categoryIds.length > 0) && Object.values(devices).some(Boolean))), restart: z.boolean().default(false) }),
  z.strictObject({ action: z.enum(["trash", "restore", "disable"]), ids }),
  z.strictObject({ action: z.literal("purge"), ids, confirmation: z.literal(true) }),
  z.strictObject({ action: z.literal("disable_all") }),
  z.strictObject({ action: z.literal("trash_all"), confirmation: z.literal("HAPUS") }),
  z.strictObject({ action: z.literal("empty_trash"), confirmation: z.literal("HAPUS"), revision: z.hex().length(64) }),
  z.strictObject({ action: z.literal("status"), id: z.uuid(), status: z.enum(["active", "disabled", "draft"]) }),
  z.strictObject({ action: z.enum(["delete", "reset_stats"]), id: z.uuid() }),
]);
export type AdSettings = z.infer<typeof adSettings>;
export type AdBanner = AdSettings["banners"][number];
export type AdStats = Record<string, { views: number; clicks: number }>;

export function adQuotaReached(banner: AdBanner, total?: AdStats[string]) {
  return !!total && ((banner.maxViews > 0 && total.views >= banner.maxViews) || (banner.maxClicks > 0 && total.clicks >= banner.maxClicks));
}

export function adStatus(ads: AdSettings, banner: AdBanner, now: number, total?: AdStats[string]) {
  if (banner.draft) return "draft";
  if (!ads.enabled || !ads.slots[banner.position] || !banner.enabled || !Object.values(banner.devices).some(Boolean) || adQuotaReached(banner, total)) return "disabled";
  if (Date.parse(banner.expiresAt) <= now) return "expired";
  return banner.startsAt && Date.parse(banner.startsAt) > now ? "scheduled" : "active";
}

export const adPublicInput = z.object({
  page: z.enum(["article", "archive", "other"]).default("article"),
  category: z.uuid().optional(),
  device: device.default("desktop"),
});
export const adTrackingInput = adPublicInput.extend({ id: z.uuid(), event: z.enum(["view", "click", "dismiss"]) });

export const adDailyStatsQuery = z.object({
  days: z.enum(["7", "30", "90"]).default("7").transform(Number),
  position: position.optional(),
  bannerId: z.uuid().optional(),
  breakdown: z.literal("1").optional(),
});
