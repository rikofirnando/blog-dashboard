import { randomInt, randomUUID } from "node:crypto";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import type { z } from "zod";
import { getDb } from "../../db/client";
import { adBannerStats, categories, media, siteSettings } from "../../db/schema";
import { adSettings, adStatus, type AdBanner, type adInput, type adPublicInput, type adTrackingInput } from "../../lib/ads-input";
import { mediaUrl } from "../../lib/media-path";
import { AuthError, conflict } from "../auth/errors";
import { requirePermission } from "../auth/session";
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
  return { initial, stats: Object.fromEntries(stats.map(({ bannerId, views, clicks }) => [bannerId, { views, clicks }])),
    categories: options, serverNow: Date.now() };
}

export async function manageAds(token: string | undefined, data: z.infer<typeof adInput>, details: RequestDetails) {
  return securityTransaction(async (tx) => {
    const actor = await requirePermission("settings:manage", token, tx);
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
        const [asset] = await tx.select({ width: media.width, height: media.height }).from(media).where(and(
          eq(media.id, banner.mediaId), eq(media.kind, "image"), eq(media.status, "ready"), isNull(media.deletedAt),
        ));
        const ratio = asset?.width && asset.height ? asset.width / asset.height : 0;
        if (banner.position === "right" ? ratio < 0.4 || ratio > 1.4 : ratio < 3) throw new AuthError(422, { error: "AD_DIMENSIONS" });
        const { days, hours, minutes } = banner.duration;
        const durationMs = (days * 1440 + hours * 60 + minutes) * 60_000;
        const scheduleChanged = !old || data.restart || banner.startAt !== old.startAt || banner.endAt !== old.endAt ||
          days !== old.duration.days || hours !== old.duration.hours || minutes !== old.duration.minutes;
        const startsAt = banner.startAt ?? (scheduleChanged ? new Date().toISOString() : old?.startsAt);
        const expiresAt = banner.endAt ?? (scheduleChanged ? new Date(Date.parse(startsAt!) + durationMs).toISOString() : old.expiresAt);
        if (startsAt && Date.parse(expiresAt) <= Date.parse(startsAt)) throw new AuthError(400, { error: "AD_DATES" });
        const saved = { ...banner, categoryIds: requestedCategories, id, startsAt, expiresAt };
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
  return banner.devices[device] && (banner.target === "all" || banner.target === page ||
    (banner.target === "category" && page === "article" && !!category && banner.categoryIds.includes(category)));
}

export async function publicAds(context: AdContext) {
  const ads = await readAds();
  const now = Date.now();
  const available = ads.banners.filter((banner) => matchesAudience(banner, context));
  const active = available.filter((banner) => adStatus(ads, banner, now) === "active").sort((a, b) => a.priority - b.priority);
  if (ads.rotation === "random") {
    for (let index = active.length - 1; index > 0; index--) {
      const other = randomInt(index + 1);
      [active[index], active[other]] = [active[other], active[index]];
    }
  }
  const upcoming = available.filter((banner) => adStatus(ads, banner, now) === "scheduled")
    .map(({ startsAt }) => Date.parse(startsAt!));
  const assets = active.length ? await getDb().select({ id: media.id, path: media.storagePath, width: media.width, height: media.height })
    .from(media).where(and(inArray(media.id, active.map(({ mediaId }) => mediaId)), eq(media.kind, "image"),
      eq(media.status, "ready"), isNull(media.deletedAt))) : [];
  const byId = new Map(assets.map((asset) => [asset.id, asset]));
  const banners = active.flatMap(({ id, mediaId, name, url, position, expiresAt, sponsor }) => {
    const asset = byId.get(mediaId);
    const image = asset && mediaUrl(asset.path);
    return image && asset?.width && asset.height ? [{ id, name, url, position, expiresAt, image, sponsor, width: asset.width, height: asset.height }] : [];
  });
  return { interval: ads.interval, closeClicks: ads.closeClicks, now, nextStart: upcoming.length ? Math.min(...upcoming) : null, banners };
}

export async function trackAd(data: z.infer<typeof adTrackingInput>, details: RequestDetails) {
  if (!await reserveAttempt(limitKey("ad-event", details.ipHash), 60_000, 120)) return;
  await getDb().transaction(async (tx) => {
    const [settings] = await tx.select({ value: siteSettings.value }).from(siteSettings).where(eq(siteSettings.key, key)).for("share");
    if (!settings) return;
    const ads = adSettings.parse(settings.value);
    const banner = ads.banners.find(({ id }) => id === data.id);
    if (!banner || !matchesAudience(banner, data) || adStatus(ads, banner, Date.now()) !== "active" ||
      (data.event === "click" && !banner.url)) return;
    const column = data.event === "view" ? "views" : "clicks";
    await tx.insert(adBannerStats).values({ bannerId: banner.id, [column]: 1 })
      .onConflictDoUpdate({ target: adBannerStats.bannerId, set: { [column]: sql`${adBannerStats[column]} + 1` } });
  });
}
