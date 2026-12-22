import { randomInt, randomUUID } from "node:crypto";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import type { z } from "zod";
import { getDb } from "../../db/client";
import { adBannerStats, categories, media, siteSettings } from "../../db/schema";
import { placements, creativeSize, adQuotaReached, adSettings, adStatus, type AdBanner, type adInput, type adPublicInput, type adTrackingInput } from "../../lib/ads-input";
import { mediaUrl } from "../../lib/media-path";
import { AuthError, conflict } from "../auth/errors";
import { requireManagementPermission } from "../auth/session";
import { audit, securityTransaction, type Database, type RequestDetails, type Transaction } from "./security";

import { limitKey, reserveAttempt } from "./rate-limit";

const key = "article.ads";
const fallback = { enabled: false, slots: { top: true, middle: true, bottom: true, right: true }, interval: 5, closeClicks: 5, banners: [] };

export async function readAds(db: Database | Transaction = getDb()) {
  const [row] = await db.select({ value: siteSettings.value }).from(siteSettings).where(eq(siteSettings.key, key));
  return adSettings.parse(row?.value ?? fallback);
}

export async function adsWorkspace() {
  const [initial, stats, options] = await Promise.all([
    readAds(), getDb().select().from(adBannerStats),
    getDb().select({ id: categories.id, name: categories.name }).from(categories).orderBy(categories.name),
  ]);
  const ids = [...new Set(initial.banners.flatMap(({ mediaId }) => mediaId ? [mediaId] : []))];
  const images = ids.length ? await getDb().select({ id: media.id, path: media.storagePath }).from(media)
    .where(and(inArray(media.id, ids), eq(media.status, "ready"), isNull(media.deletedAt))) : [];
  return { initial, previews: Object.fromEntries(images.map(({ id, path }) => [id, mediaUrl(path)])), stats: Object.fromEntries(stats.map(({ bannerId, views, clicks }) => [bannerId, { views, clicks }])),
    categories: options, serverNow: Date.now() };
}

export async function manageAds(token: string | undefined, data: z.infer<typeof adInput>, details: RequestDetails) {
  return securityTransaction(async (tx) => {
    const actor = await requireManagementPermission("ads:manage", token, tx);
    const ads = await readAds(tx);
    let id: string | null = null;
    if (data.action === "settings") Object.assign(ads, data.preferences);
    else {
      id = data.id ?? randomUUID();
      const old = ads.banners.find((banner) => banner.id === id);
      if (data.id && !old) throw new AuthError(404, { error: "AD_NOT_FOUND" });
      if (data.action !== "save") {
        if (data.action === "delete") ads.banners = ads.banners.filter((banner) => banner.id !== id);
      } else {
        if (!old && ads.banners.length >= 100) throw conflict("AD_LIMIT");
        const { banner } = data;
        const requestedCategories = [...new Set(banner.categoryIds)];
        if (banner.target === "category" &&
          await tx.$count(categories, inArray(categories.id, requestedCategories)) !== requestedCategories.length) {
          throw new AuthError(400, { error: "AD_CATEGORY" });
        }
        if (banner.mediaId && !await tx.$count(media, and(
          eq(media.id, banner.mediaId), eq(media.kind, "image"), eq(media.status, "ready"), isNull(media.deletedAt),
        ))) throw new AuthError(422, { error: "AD_IMAGE" });
        const { days, hours, minutes } = banner.duration;
        const durationMs = (days * 1440 + hours * 60 + minutes) * 60_000;
        const scheduleChanged = !old || data.restart || banner.startAt !== old.startAt || banner.endAt !== old.endAt ||
          days !== old.duration.days || hours !== old.duration.hours || minutes !== old.duration.minutes;
        const startsAt = banner.startAt ?? (scheduleChanged ? new Date().toISOString() : old?.startsAt);
        const expiresAt = banner.endAt ?? (scheduleChanged ? new Date(Date.parse(startsAt!) + durationMs).toISOString() : old.expiresAt);
        if (startsAt && Date.parse(expiresAt) <= Date.parse(startsAt)) throw new AuthError(400, { error: "AD_DATES" });
        const saved = { ...banner, placement: placements[banner.position], categoryIds: requestedCategories, id, startsAt, expiresAt };
        ads.banners = old ? ads.banners.map((item) => item.id === id ? saved : item) : [...ads.banners, saved];
      }
    }
    await tx.insert(siteSettings).values({ key, value: ads, updatedBy: actor.id })
      .onConflictDoUpdate({ target: siteSettings.key, set: { value: ads, updatedBy: actor.id } });
    if (data.action === "delete" || data.action === "reset_stats") {
      await tx.delete(adBannerStats).where(eq(adBannerStats.bannerId, data.id));
    }
    await audit(tx, "ads." + data.action, details, actor.id, id, {}, "ads");
    return ads;
  });
}

type AdContext = z.infer<typeof adPublicInput>;

function matchesAudience(banner: AdBanner, { page, category, device }: AdContext) {
  return (page === "article" || device === "desktop") && banner.devices[device] && (banner.target === "all" || banner.target === page ||
    (banner.target === "category" && page === "article" && !!category && banner.categoryIds.includes(category)));
}

export async function publicAds(context: AdContext, allDevices = false) {
  const ads = await readAds();
  const now = Date.now();
  const available = ads.banners.filter((banner) => allDevices
    ? (["desktop", "tablet", "mobile"] as const).some(device => matchesAudience(banner, { ...context, device }))
    : matchesAudience(banner, context));
  const stats = available.length ? await getDb().select().from(adBannerStats)
    .where(inArray(adBannerStats.bannerId, available.map(({ id }) => id))) : [];
  const totals = new Map(stats.map((row) => [row.bannerId, row]));
  const status = (banner: AdBanner) => adStatus(ads, banner, now, totals.get(banner.id));
  const ctr = (id: string) => {
    const row = totals.get(id);
    return row?.views ? row.clicks / row.views : 0;
  };
  const active = available.filter((banner) => status(banner) === "active")
    .sort((a, b) => (ads.rotation === "ctr" ? ctr(b.id) - ctr(a.id) : 0) || a.priority - b.priority);
  if (ads.rotation === "random") {
    for (let index = active.length - 1; index > 0; index--) {
      const other = randomInt(index + 1);
      [active[index], active[other]] = [active[other], active[index]];
    }
  }
  const upcoming = available.filter((banner) => status(banner) === "scheduled")
    .map(({ startsAt }) => Date.parse(startsAt!));
  const ids = active.flatMap(({ mediaId }) => mediaId ? [mediaId] : []);
  const assets = ids.length ? await getDb().select({ id: media.id, path: media.storagePath })
    .from(media).where(and(inArray(media.id, ids), eq(media.kind, "image"),
      eq(media.status, "ready"), isNull(media.deletedAt))) : [];
  const byId = new Map(assets.map((asset) => [asset.id, mediaUrl(asset.path)]));
  const banners = active.flatMap((item) => {
    const { id, mediaId, name, url, position, expiresAt, sponsor, fallback, maxViews, maxClicks,
      devices, kind, headline, description, cta, alt, fit, mobileImageUrl } = item;
    const image = item.imageUrl ?? (mediaId && byId.get(mediaId));
    if (kind === "image" && !image) return [];
    return [{ id, name, url, position, placement: placements[position], expiresAt, image, sponsor, fallback,
      devices, kind, headline, description, cta, alt, fit, mobileImageUrl,
      capped: !!(maxViews || maxClicks), ...creativeSize(position, false, item), mobile: creativeSize(position, true, item) }];
  });
  const vacancies = context.page === "article" && ads.enabled
    ? (Object.keys(placements) as (keyof typeof placements)[]).filter(key => ads.slots[key] && ads.empty[key])
    : [];
  const imageOrigins = [...new Set(available
    .filter(item => item.kind === "image" && ["active", "scheduled"].includes(status(item)))
    .flatMap(item => [item.imageUrl, item.mobileImageUrl])
    .flatMap(url => url && !url.startsWith("/") ? [new URL(url).origin] : []))];
  return { vacancies, imageOrigins, minParagraphs: ads.minParagraphs, afterParagraph: ads.afterParagraph, interval: ads.interval, closeClicks: ads.closeClicks, closeDelay: ads.closeDelay,
    frequencyCap: ads.frequencyCap, transition: ads.transition, pauseOnHover: ads.pauseOnHover, now, nextStart: upcoming.length ? Math.min(...upcoming) : null, banners };
}

export async function trackAd(data: z.infer<typeof adTrackingInput>, details: RequestDetails) {
  if (!await reserveAttempt(limitKey("ad-event", details.ipHash), 60_000, 120)) return false;
  return getDb().transaction(async (tx) => {
    const [settings] = await tx.select({ value: siteSettings.value }).from(siteSettings).where(eq(siteSettings.key, key)).for("share");
    if (!settings) return true;
    const ads = adSettings.parse(settings.value);
    const banner = ads.banners.find(({ id }) => id === data.id);
    if (!banner || !matchesAudience(banner, data) || adStatus(ads, banner, Date.now()) !== "active" ||
      (data.event === "click" && !banner.url)) return true;
    const column = data.event === "view" ? "views" : "clicks";
    const [total] = await tx.insert(adBannerStats).values({ bannerId: banner.id, [column]: 1 })
      .onConflictDoUpdate({ target: adBannerStats.bannerId, set: { [column]: sql`${adBannerStats[column]} + 1` }, setWhere: and(
        banner.maxViews ? sql`${adBannerStats.views} < ${banner.maxViews}` : undefined,
        banner.maxClicks ? sql`${adBannerStats.clicks} < ${banner.maxClicks}` : undefined,
      ) }).returning();
    return !total || adQuotaReached(banner, total);
  });
}
