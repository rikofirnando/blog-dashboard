import { z } from "zod";

export const adSlots = { top: "Atas", middle: "Tengah", bottom: "Bawah", right: "Kanan" } as const;
export const adDevices = { desktop: "Desktop", tablet: "Tablet", mobile: "Mobile" } as const;
export const adTargets = { all: "Semua Halaman Publik", article: "Hanya Detail Artikel",
  archive: "Hanya Beranda / Arsip", category: "Kategori Artikel Tertentu" } as const;
const device = z.enum(["desktop", "tablet", "mobile"]);
const dateTime = z.iso.datetime({ offset: true });

const position = z.enum(["top", "middle", "bottom", "right"]);
const duration = z.object({
  days: z.number().int().min(0).max(365), hours: z.number().int().min(0).max(23),
  minutes: z.number().int().min(0).max(59),
}).refine(({ days, hours, minutes }) => days + hours + minutes > 0);
const destination = z.url({ protocol: /^https?$/ }).max(2048).refine((value) => {
  const url = URL.parse(value);
  return !!url && !url.username && !url.password;
});
const banner = z.object({
  name: z.string().trim().min(1).max(120), url: destination.or(z.literal("")), mediaId: z.uuid(),
  position, duration, enabled: z.boolean(),
  startAt: dateTime.optional(), endAt: dateTime.optional(),
  target: z.enum(["all", "article", "archive", "category"]).default("article"),
  categoryIds: z.array(z.uuid()).max(100).default([]),
  devices: z.record(device, z.boolean()).default({ desktop: true, tablet: true, mobile: true }),
  priority: z.number().int().min(1).max(9999).default(1),
  sponsor: z.boolean().default(false),
  fallback: z.boolean().default(false),
  maxViews: z.number().int().min(0).max(1_000_000_000).default(0),
  maxClicks: z.number().int().min(0).max(1_000_000_000).default(0),
});
export const adPreferences = z.object({
  rotation: z.enum(["priority", "random", "ctr"]).default("priority"),
  transition: z.enum(["fade", "slide", "none"]).default("fade"),
  pauseOnHover: z.boolean().default(true),
  closeDelay: z.number().int().min(0).max(60).default(1),
  frequencyCap: z.number().int().min(0).max(100).default(0),
  enabled: z.boolean(), slots: z.record(position, z.boolean()),
  interval: z.number().int().min(1).max(300), closeClicks: z.number().int().min(1).max(20),
});
export const adSettings = adPreferences.extend({
  banners: z.array(banner.extend({ id: z.uuid(), startsAt: dateTime.optional(), expiresAt: dateTime })).max(100),
});
export const adInput = z.discriminatedUnion("action", [
  z.object({ action: z.literal("settings"), preferences: adPreferences }),
  z.object({ action: z.literal("save"), id: z.uuid().optional(), banner: banner.refine(({ target, categoryIds, devices }) =>
    (target !== "category" || categoryIds.length > 0) && Object.values(devices).some(Boolean)), restart: z.boolean().default(false) }),
  z.object({ action: z.enum(["delete", "reset_stats"]), id: z.uuid() }),
]);
export type AdSettings = z.infer<typeof adSettings>;
export type AdBanner = AdSettings["banners"][number];
export type AdStats = Record<string, { views: number; clicks: number }>;

export function adQuotaReached(banner: AdBanner, total?: AdStats[string]) {
  return !!total && ((banner.maxViews > 0 && total.views >= banner.maxViews) || (banner.maxClicks > 0 && total.clicks >= banner.maxClicks));
}

export function adStatus(ads: AdSettings, banner: AdBanner, now: number, total?: AdStats[string]) {
  if (!ads.enabled || !ads.slots[banner.position] || !banner.enabled || !banner.devices.desktop || adQuotaReached(banner, total)) return "disabled";
  if (Date.parse(banner.expiresAt) <= now) return "expired";
  return banner.startsAt && Date.parse(banner.startsAt) > now ? "scheduled" : "active";
}

export const adPublicInput = z.object({
  page: z.enum(["article", "archive", "other"]).default("article"),
  category: z.uuid().optional(),
  device: device.default("desktop"),
});
export const adTrackingInput = adPublicInput.extend({ id: z.uuid(), event: z.enum(["view", "click"]) });
