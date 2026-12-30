import "server-only";

import { createHash, randomInt, randomUUID } from "node:crypto";
import { and, eq, gte, inArray, isNotNull, isNull, lte, sql, sum } from "drizzle-orm";
import type { z } from "zod";
import { getDb } from "../../db/client";
import { adBannerDailyStats, adBannerStats, categories, media, siteSettings } from "../../db/schema";
import { storedBanner, placements, creativeSize, adQuotaReached, adSettings, adStatus, type AdBanner, type adDailyStatsQuery, type adInput, type adPublicInput, type adTrackingInput } from "../../lib/ads-input";
import { jakartaDate, recentJakartaDates } from "../../lib/ads-dates";
import { mediaUrl } from "../../lib/media-path";
import { AuthError, conflict } from "../auth/errors";
import { requireManagementPermission } from "../auth/session";
import { audit, securityTransaction, type Database, type RequestDetails, type Transaction } from "./security";

import { limitKey, reserveAttempt } from "./rate-limit";

const key = "article.ads";
const fallback = { enabled: false, slots: { top: true, middle: true, bottom: true, right: true }, interval: 5, closeClicks: 5, banners: [] };

export async function readAds(db: Database | Transaction = getDb()) {
  const [row] = await db.select({ value: sql`jsonb_set(${siteSettings.value}, '{banners}', coalesce((
    select jsonb_agg(banner order by ordinal)
    from jsonb_array_elements(${siteSettings.value}->'banners') with ordinality as inventory(banner, ordinal)
    where not exists (select 1 from ${adBannerStats} where ${adBannerStats.bannerId} = (banner->>'id')::uuid
      and ${adBannerStats.deletedAt} is not null)
  ), '[]'::jsonb))` }).from(siteSettings).where(eq(siteSettings.key, key));
  return adSettings.parse(row?.value ?? fallback);
}

function trashRevision(rows: { id: string; deletedAt: string }[]) {
  return createHash("sha256").update(rows.map(row => row.id + row.deletedAt).sort().join("|")).digest("hex");
}

export async function adsWorkspace() {
  const [[initial, stats], options] = await Promise.all([
    getDb().transaction(async tx => [await readAds(tx), await tx.select().from(adBannerStats)] as const,
      { isolationLevel: "repeatable read", accessMode: "read only" }),
    getDb().select({ id: categories.id, name: categories.name }).from(categories).orderBy(categories.name),
  ]);
  const ids = [...new Set(initial.banners.flatMap(({ mediaId }) => mediaId ? [mediaId] : []))];
  const images = ids.length ? await getDb().select({ id: media.id, path: media.storagePath }).from(media)
    .where(and(inArray(media.id, ids), eq(media.status, "ready"), isNull(media.deletedAt))) : [];
  const trash = stats.flatMap(row => row.deletedAt ? [{ ...storedBanner.parse(row.deletedBanner), deletedAt: row.deletedAt.toISOString() }] : []);
  trash.sort((a, b) => b.deletedAt.localeCompare(a.deletedAt) || a.id.localeCompare(b.id));
  return { initial, trash, revision: trashRevision(trash), previews: Object.fromEntries(images.map(({ id, path }) => [id, mediaUrl(path)])), stats: Object.fromEntries(stats.map(({ bannerId, views, clicks }) => [bannerId, { views, clicks }])),
    categories: options, serverNow: Date.now() };
}

export async function summarizeDailyAds(token: string | undefined, filter: z.infer<typeof adDailyStatsQuery>) {
  await requireManagementPermission("ads:manage", token);
  return getDb().transaction(async tx => {
    const [start] = await tx.select({ value: siteSettings.value }).from(siteSettings)
      .where(eq(siteSettings.key, "article.ads.dailyStatsStartedAt"));
    const startedAt = typeof start?.value === "string" ? new Date(start.value).toISOString() : null;
    const startDate = startedAt ? jakartaDate(new Date(startedAt)) : null;
    const dates = recentJakartaDates(new Date(), filter.days * (filter.breakdown ? 2 : 1));
    const currentDates = dates.slice(-filter.days);
    const currentStart = currentDates[0]!;
    const previousComplete = Boolean(filter.breakdown && startedAt && startDate &&
      (startDate < dates[0]! || startedAt === new Date(dates[0]! + "T00:00:00+07:00").toISOString()));
    const { banners } = await readAds(tx);
    const filteredBanners = banners.filter(banner =>
      (!filter.position || banner.position === filter.position) &&
      (!filter.bannerId || banner.id === filter.bannerId),
    );
    const bannerIds = filteredBanners.map(banner => banner.id);
    const table = adBannerDailyStats;
    const dimensions = filter.breakdown ? [table.date, table.bannerId] : [table.date];
    const rows = startDate && bannerIds.length > 0 ? await tx.select({
      bannerId: filter.breakdown ? table.bannerId : sql<null>`null`,
      date: table.date, views: sum(table.views).mapWith(Number),
      clicks: sum(table.clicks).mapWith(Number), dismissals: sum(table.dismissals).mapWith(Number),
    }).from(table).where(and(
      gte(table.date, previousComplete ? dates[0]! : currentStart), gte(table.date, startDate), lte(table.date, dates.at(-1)!),
      inArray(table.bannerId, bannerIds),
    )).groupBy(...dimensions) : [];
    const emptyCounts = () => ({ views: 0, clicks: 0, dismissals: 0 });
    type Counts = ReturnType<typeof emptyCounts>;
    const byDate = new Map<string, Counts>();
    const byBanner = new Map<string, Counts>();
    const previous = previousComplete ? emptyCounts() : null;
    function addCounts(total: Counts, counts: Counts) {
      total.views += counts.views;
      total.clicks += counts.clicks;
      total.dismissals += counts.dismissals;
    }
    for (const { date, bannerId, ...counts } of rows) {
      if (date < currentStart) {
        if (previous) addCounts(previous, counts);
        continue;
      }
      const day = byDate.get(date) ?? emptyCounts();
      addCounts(day, counts);
      byDate.set(date, day);
      if (bannerId) {
        const banner = byBanner.get(bannerId) ?? emptyCounts();
        addCounts(banner, counts);
        byBanner.set(bannerId, banner);
      }
    }
    return {
      startedAt, startDate, timeZone: "Asia/Jakarta",
      daily: currentDates.map(date => ({
        date,
        partial: date === startDate,
        counts: !startDate || date < startDate ? null : byDate.get(date) ?? emptyCounts(),
      })),
      ...(filter.breakdown ? {
        previous,
        banners: filteredBanners.map(({ id, name, position }) => ({ id, name, position, ...byBanner.get(id) ?? emptyCounts() })),
      } : {}),
    };
  }, { isolationLevel: "repeatable read", accessMode: "read only" });
}

export async function manageAds(token: string | undefined, data: z.infer<typeof adInput>, details: RequestDetails) {
  return securityTransaction(async (tx) => {
    const actor = await requireManagementPermission("ads:manage", token, tx);
    await tx.select({ key: siteSettings.key }).from(siteSettings).where(eq(siteSettings.key, key)).for("update");
    const ads = await readAds(tx);
    let count = 0;
    let id: string | null = "id" in data ? data.id ?? null : null;
    if (data.action === "settings") Object.assign(ads, data.preferences);
    else if (data.action === "trash" || data.action === "trash_all" || data.action === "delete") {
      const ids = "ids" in data ? data.ids : "id" in data ? [data.id] : ads.banners.map(item => item.id);
      const selected = ads.banners.filter(item => ids.includes(item.id));
      count = selected.length;
      for (const banner of selected) {
        const archived = { deletedAt: sql`now()`, deletedBanner: banner };
        await tx.insert(adBannerStats).values({ bannerId: banner.id, ...archived })
          .onConflictDoUpdate({ target: adBannerStats.bannerId, set: archived });
      }
      ads.banners = ads.banners.filter(item => !ids.includes(item.id));
    } else if (data.action === "restore" || data.action === "purge" || data.action === "empty_trash") {
      const filter = and(isNotNull(adBannerStats.deletedAt), "ids" in data ? inArray(adBannerStats.bannerId, data.ids) : undefined);
      if (data.action === "empty_trash") {
        const archived = await tx.select({ id: adBannerStats.bannerId, deletedAt: adBannerStats.deletedAt }).from(adBannerStats).where(filter);
        if (trashRevision(archived.map(row => ({ id: row.id, deletedAt: row.deletedAt!.toISOString() }))) !== data.revision) throw conflict("TRASH_CHANGED");
      }
      if (data.action === "restore") {
        const rows = await tx.select().from(adBannerStats).where(filter);
        count = rows.length;
        if (ads.banners.length + rows.length > 100) throw conflict("AD_LIMIT");
        ads.banners.push(...rows.map(row => ({ ...storedBanner.parse(row.deletedBanner), enabled: false, draft: false })));
        await tx.update(adBannerStats).set({ deletedAt: null, deletedBanner: null }).where(filter);
      } else {
        const deleted = await tx.delete(adBannerStats).where(filter).returning({ id: adBannerStats.bannerId });
        count = deleted.length;
        if (count) await tx.delete(adBannerDailyStats)
          .where(inArray(adBannerDailyStats.bannerId, deleted.map(row => row.id)));
      }
    } else if (data.action === "status") {
      const banner = ads.banners.find(item => item.id === data.id);
      if (!banner) throw new AuthError(404, { error: "AD_NOT_FOUND" });
      banner.enabled = data.status === "active";
      banner.draft = data.status === "draft";
      count = 1;
    } else if (data.action === "disable_all" || data.action === "disable") {
      const counters = data.action === "disable_all" ? await tx.select().from(adBannerStats).where(isNull(adBannerStats.deletedAt)) : [];
      const totals = new Map(counters.map(row => [row.bannerId, row]));
      const now = Date.now();
      const selected = ads.banners.filter(banner => data.action === "disable"
        ? data.ids.includes(banner.id) : adStatus(ads, banner, now, totals.get(banner.id)) === "active");
      count = selected.length;
      for (const banner of selected) {
        banner.enabled = false;
        banner.draft = false;
      }
    } else if (data.action === "save" || data.action === "reset_stats") {
      id = data.id ?? randomUUID();
      const old = ads.banners.find((banner) => banner.id === id);
      if (data.id && !old) throw new AuthError(404, { error: "AD_NOT_FOUND" });
      if (data.action === "save") {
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
    if (data.action === "reset_stats") {
      await tx.delete(adBannerStats).where(eq(adBannerStats.bannerId, data.id));
    }
    await audit(tx, "ads." + data.action, details, actor.id, id, { count, ...("ids" in data ? { ids: data.ids } : {}) }, "ads");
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
    .where(and(isNull(adBannerStats.deletedAt), inArray(adBannerStats.bannerId, available.map(({ id }) => id)))) : [];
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
  const date = jakartaDate(new Date());
  const dismissal = data.event === "dismiss";
  if (!await reserveAttempt(limitKey(dismissal ? "ad-dismiss" : "ad-event", details.ipHash), 60_000, 120)) return false;
  return getDb().transaction(async (tx) => {
    const [settings] = await tx.select({ value: siteSettings.value }).from(siteSettings).where(eq(siteSettings.key, key)).for("share");
    if (!settings) return true;
    const ads = await readAds(tx);
    const banner = ads.banners.find(({ id }) => id === data.id);
    if (!banner || !matchesAudience(banner, data) || adStatus(ads, banner, Date.now()) !== "active" ||
      (data.event === "click" && !banner.url)) return true;
    const dailyColumn = dismissal ? "dismissals" : data.event === "view" ? "views" : "clicks";
    const daily = adBannerDailyStats;
    const incrementDaily = () => tx.insert(daily).values({ bannerId: banner.id, date, [dailyColumn]: 1 })
      .onConflictDoUpdate({ target: [daily.bannerId, daily.date], set: { [dailyColumn]: sql`${daily[dailyColumn]} + 1` } });
    if (dismissal) {
      await incrementDaily();
      return false;
    }
    const column = data.event === "view" ? "views" : "clicks";
    const [total] = await tx.insert(adBannerStats).values({ bannerId: banner.id, [column]: 1 })
      .onConflictDoUpdate({ target: adBannerStats.bannerId, set: { [column]: sql`${adBannerStats[column]} + 1` }, setWhere: and(isNull(adBannerStats.deletedAt),
        banner.maxViews ? sql`${adBannerStats.views} < ${banner.maxViews}` : undefined,
        banner.maxClicks ? sql`${adBannerStats.clicks} < ${banner.maxClicks}` : undefined,
      ) }).returning();
    if (total) await incrementDaily();
    return !total || adQuotaReached(banner, total);
  });
}
