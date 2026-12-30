import { readFile } from "node:fs/promises";
import { PostgreSqlContainer } from "@testcontainers/postgresql";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { eq } from "drizzle-orm";
import { expect, it, vi } from "vitest";
import { GET, PATCH } from "../../app/api/admin/ads/route";
import { POST } from "../../app/api/public/ads/route";
import { performanceReport } from "../../app/admin/ads/performance-data";
import { closePool, getDb, getPool } from "../../db/client";
import { adBannerDailyStats, adBannerStats, sessions, siteSettings, userPermissions, users } from "../../db/schema";
import { placements, type AdSettings } from "../../lib/ads-input";
import { recentJakartaDates } from "../../lib/ads-dates";
import { digest, newToken } from "../auth/crypto";
import { adsWorkspace, manageAds, publicAds, readAds, trackAd } from "./ads";

it("memigrasikan iklan lama, memeriksa akses dan mengelola empat slot dengan statistik", async () => {
  const container = await new PostgreSqlContainer("postgres:16-alpine").start();
  try {
    vi.stubEnv("DATABASE_URL", container.getConnectionUri());
    vi.stubEnv("APP_URL", "https://blog.test");
    vi.stubEnv("AUTH_SECRET", newToken());
    const db = getDb();
    await migrate(db, { migrationsFolder: "./drizzle" });
    for (const name of ["0027_banner_trash.sql", "0028_banner_trash_index.sql"]) {
      const migration = await readFile("drizzle/" + name, "utf8");
      await getPool().query(migration);
      await getPool().query(migration);
    }
    const { rows: columns } = await getPool().query("SELECT data_type, is_nullable FROM information_schema.columns WHERE table_name = 'ad_banner_stats' AND column_name = 'deleted_at'");
    expect(columns).toEqual([{ data_type: "timestamp with time zone", is_nullable: "YES" }]);
    const { rows: indexes } = await getPool().query("SELECT indexdef FROM pg_indexes WHERE indexname = 'ad_banner_stats_deleted_at_idx'");
    expect(indexes[0]?.indexdef).toContain("WHERE (deleted_at IS NOT NULL)");
    const prefs = { enabled: true, slots: { top: true, middle: true, bottom: true, right: true }, interval: 5, closeClicks: 1 };
    const base = { enabled: true, name: "Kampanye", duration: { days: 1, hours: 0, minutes: 0 }, url: "https://example.org" };
    const id = crypto.randomUUID();
    await db.insert(siteSettings).values({ key: "article.ads", value: { ...prefs, banners: [{ ...base, id, position: "right",
      mediaId: crypto.randomUUID(), expiresAt: "2035-01-01T00:00:00Z", devices: { desktop: true, tablet: true, mobile: true } }] } });
    const migration = await readFile("drizzle/0026_article_ad_placements.sql", "utf8");
    await getPool().query(migration);
    await getPool().query(migration);
    expect((await readAds()).banners[0]).toMatchObject({ id, placement: "article_sidebar_right", devices: { mobile: false } });

    const token = newToken();
    const patch = (data: object, cookie = token, origin = "https://blog.test") => PATCH(new Request("https://blog.test/api/admin/ads", {
      method: "PATCH", headers: { Origin: origin, Cookie: "__Host-riko-session=" + cookie, "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }), {});
    const summary = (search = "", cookie?: string) => GET(new Request("https://blog.test/api/admin/ads" + search, {
      headers: cookie ? { Cookie: "__Host-riko-session=" + cookie } : {},
    }), {});
    expect((await summary()).status).toBe(401);
    const remove = { action: "trash", ids: [id] };
    const actions = [remove, { action: "delete", id }, { action: "restore", ids: [id] },
      { action: "purge", ids: [id], confirmation: true }, { action: "empty_trash", confirmation: "HAPUS", revision: "a".repeat(64) },
      { action: "trash_all", confirmation: "HAPUS" }, { action: "disable_all" }, { action: "disable", ids: [id] },
      { action: "status", id, status: "active" }, { action: "reset_stats", id }];
    for (const action of actions) expect((await patch(action)).status).toBe(401);
    const [user] = await db.insert(users).values({ name: "Admin", email: "test@example.org", totpEnabled: true }).returning();
    await db.insert(sessions).values({ id: digest(token), userId: user.id, expiresAt: new Date(Date.now() + 3600000) });
    for (const action of actions) expect((await patch(action)).status).toBe(403);
    expect((await summary("", token)).status).toBe(403);
    await expect(manageAds(token, { action: "disable_all" }, { ipHash: "fixture", userAgent: null })).rejects.toMatchObject({ status: 403 });
    await db.insert(userPermissions).values({ userId: user.id, permission: "ads:manage" });
    expect((await summary("?days=14", token)).status).toBe(400);
    const emptySummary = await (await summary("?days=90", token)).json();
    expect(emptySummary.daily).toHaveLength(90);
    expect(emptySummary.daily[0].counts).toBeNull();
    expect(emptySummary.daily.at(-1).counts).toEqual({ views: 0, clicks: 0, dismissals: 0 });
    expect((await patch({ action: "status", id, status: "disabled" })).status).toBe(200);
    expect((await patch({ action: "status", id, status: "active" })).status).toBe(200);
    await db.update(users).set({ isSuperAdmin: true });
    for (const action of actions) expect((await patch(action, token, "https://other.test")).status).toBe(403);
    expect((await patch(remove, token, "")).status).toBe(403);
    expect((await patch(remove)).status).toBe(200);
    expect((await readAds()).banners).toHaveLength(0);
    expect((await db.select().from(adBannerStats))[0]?.deletedAt).toBeInstanceOf(Date);
    expect((await patch({ action: "restore", ids: [id] })).status).toBe(200);
    expect((await readAds()).banners[0]?.enabled).toBe(false);
    expect((await patch({ action: "trash_all", confirmation: "hapus" })).status).toBe(400);
    expect((await patch(remove)).status).toBe(200);
    expect((await patch({ action: "purge", ids: [id] })).status).toBe(400);
    expect((await patch({ action: "purge", ids: [id], confirmation: true })).status).toBe(200);
    expect(await db.select().from(adBannerStats)).toHaveLength(0);
    const empty = { top: false, middle: true, bottom: false, right: false };
    expect((await patch({ action: "settings", preferences: { ...prefs, empty, afterParagraph: 3 } })).status).toBe(200);
    const creative = { ...base, imageUrl: "https://cdn.example.org/ad.png", placement: placements.top };
    for (const invalid of [{ url: "javascript:alert(1)" }, { maxHeight: 901 }]) {
      expect((await patch({ action: "save", banner: { ...creative, ...invalid } })).status).toBe(400);
    }
    for (const placement of Object.values(placements)) {
      expect((await patch({ action: "save", banner: { ...creative, placement } })).status).toBe(200);
    }
    const context = { page: "article", device: "desktop" } as const;
    const postEvent = (id: string, event: "view" | "click") => POST(new Request("https://blog.test/api/public/ads", {
      method: "POST", headers: { Origin: "https://blog.test", "Content-Type": "application/json" },
      body: JSON.stringify({ ...context, id, event }),
    }), {});
    const ads = await publicAds(context);
    expect(ads.banners.map(item => item.placement)).toEqual(Object.values(placements));
    expect(ads.afterParagraph).toBe(3);
    const middle = ads.banners[1]!;
    const updated: AdSettings = await (await patch({ action: "save", id: middle.id,
      banner: { ...creative, placement: placements.middle, draft: true } })).json();
    expect(updated.banners[1]?.draft).toBe(true);
    expect((await publicAds(context)).banners).toHaveLength(3);
    expect((await publicAds(context)).vacancies).toContain("middle");
    const tracked = ads.banners[0]!.id;
    await db.insert(adBannerStats).values({ bannerId: tracked, views: 40, clicks: 10 });
    await Promise.all(Array.from({ length: 8 }, (_, index) =>
      trackAd({ ...context, id: tracked, event: "view" }, { ipHash: "fixture-" + index, userAgent: null })));
    expect((await postEvent(tracked, "click")).status).toBe(204);
    await trackAd({ ...context, id: tracked, event: "dismiss" }, { ipHash: "fixture", userAgent: null });
    expect(await db.select().from(adBannerStats)).toMatchObject([{ views: 48, clicks: 11 }]);
    const firstDaily = { views: 8, clicks: 1, dismissals: 1 };
    const [dailyRow] = await db.select().from(adBannerDailyStats).where(eq(adBannerDailyStats.bannerId, tracked));
    expect(dailyRow).toMatchObject(firstDaily);
    const dailyReport = async (position: string) => (await summary(
      "?days=30&bannerId=" + tracked + "&position=" + position, token,
    )).json();
    const report = await dailyReport("top");
    expect(report.daily).toHaveLength(30);
    expect(report.daily.find((row: { date: string }) => row.date === dailyRow!.date).counts).toEqual(firstDaily);
    expect((await dailyReport("right")).daily.at(-1).counts).toEqual({ views: 0, clicks: 0, dismissals: 0 });
    const dashboardResponse = () => summary("?days=7&breakdown=1&bannerId=" + tracked, token).then(res => res.json());
    const chart = performanceReport(await dashboardResponse());
    expect(chart.daily.find(row => row.date === dailyRow!.date)).toMatchObject({ views: 8, clicks: 1, ctr: 1 / 8 });
    expect(chart.ranking).toMatchObject([{ id: tracked, views: 8, clicks: 1 }]);
    expect(chart.positions.find(row => row.position === "top")).toMatchObject(chart.totals);
    expect(chart.previous).toBeNull();
    expect((await postEvent(tracked, "view")).status).toBe(204);
    expect((await postEvent(tracked, "click")).status).toBe(204);
    const daily = { views: 9, clicks: 2, dismissals: 1 };
    const counts = { views: 49, clicks: 12 };
    expect(performanceReport(await dashboardResponse()).totals).toEqual({ views: daily.views, clicks: daily.clicks, ctr: 2 / 9 });
    expect((await adsWorkspace()).stats[tracked]).toEqual(counts);
    const [priorStart] = recentJakartaDates(new Date(), 14);
    const startKey = eq(siteSettings.key, "article.ads.dailyStatsStartedAt");
    await db.insert(adBannerDailyStats).values({ bannerId: tracked, date: priorStart!, views: 20, clicks: 2 });
    await db.update(siteSettings).set({ value: priorStart + "T00:01:00+07:00" }).where(startKey);
    expect((await dashboardResponse()).previous).toBeNull();
    await db.update(siteSettings).set({ value: priorStart + "T00:00:00+07:00" }).where(startKey);
    expect(performanceReport(await dashboardResponse()).previous).toEqual({ views: 20, clicks: 2, ctr: 0.1 });
    await db.delete(adBannerDailyStats).where(eq(adBannerDailyStats.date, priorStart!));
    await db.update(siteSettings).set({ value: report.startedAt }).where(startKey);
    expect((await patch({ action: "purge", ids: [tracked], confirmation: true })).status).toBe(200);
    expect((await readAds()).banners.some(b => b.id === tracked)).toBe(true);
    expect((await patch({ action: "status", status: "draft", id: tracked })).status).toBe(200);
    expect((await publicAds(context)).banners.some(b => b.id === tracked)).toBe(false);
    expect((await patch({ action: "disable", ids: [tracked] })).status).toBe(200);
    expect((await publicAds(context)).banners.some(b => b.id === tracked)).toBe(false);
    expect((await patch({ action: "status", status: "active", id: tracked })).status).toBe(200);
    expect((await publicAds(context)).banners.some(b => b.id === tracked)).toBe(true);
    const beforeTrash = await readAds();
    expect((await patch({ action: "delete", id: tracked })).status).toBe(200);
    const deleted = (await adsWorkspace()).trash.find(b => b.id === tracked)!;
    const countsOnTrackedDay = (report: { daily: { date: string; counts: unknown }[] }) =>
      report.daily.find(row => row.date === dailyRow!.date)?.counts;
    const zero = { views: 0, clicks: 0, dismissals: 0 };
    expect(countsOnTrackedDay(await dailyReport("top"))).toEqual(zero);
    expect(countsOnTrackedDay(await (await summary("", token)).json())).toEqual(zero);
    expect(await db.select().from(adBannerDailyStats).where(eq(adBannerDailyStats.bannerId, tracked)))
      .toMatchObject([daily]);
    expect(deleted.deletedAt).toBeTruthy();
    expect((await adsWorkspace()).stats[tracked]).toEqual(counts);
    // A stale JSON inventory must not bypass the tombstone in any reader or mutation.
    await db.update(siteSettings).set({ value: beforeTrash }).where(eq(siteSettings.key, "article.ads"));
    expect((await readAds()).banners.some(b => b.id === tracked)).toBe(false);
    expect((await adsWorkspace()).initial.banners.some(b => b.id === tracked)).toBe(false);
    expect((await publicAds(context)).banners.some(b => b.id === tracked)).toBe(false);
    for (const event of ["view", "click"] as const) {
      await trackAd({ ...context, id: tracked, event }, { ipHash: "fixture", userAgent: null });
    }
    expect((await adsWorkspace()).stats[tracked]).toEqual(counts);
    for (const action of ["status", "reset_stats"]) {
      expect((await patch({ action, id: tracked, ...(action === "status" && { status: "active" }) })).status).toBe(404);
    }
    expect((await patch({ action: "trash", ids: [tracked] })).status).toBe(200);
    expect((await adsWorkspace()).trash.find(b => b.id === tracked)?.deletedAt).toBe(deleted.deletedAt);
    expect((await patch({ action: "restore", ids: [tracked] })).status).toBe(200);
    expect(countsOnTrackedDay(await dailyReport("top"))).toEqual(daily);
    expect((await patch({ action: "restore", ids: [tracked] })).status).toBe(200);
    expect((await readAds()).banners.filter(b => b.id === tracked)).toHaveLength(1);
    expect((await readAds()).banners.find(b => b.id === tracked)).toMatchObject({ enabled: false, draft: false });
    expect((await adsWorkspace()).stats[tracked]).toEqual(counts);
    expect((await publicAds(context)).banners.some(b => b.id === tracked)).toBe(false);
    expect((await patch({ action: "status", status: "active", id: tracked })).status).toBe(200);
    expect((await patch({ action: "disable_all" })).status).toBe(200);
    expect((await publicAds(context)).banners).toHaveLength(0);
    expect((await readAds()).banners.find(banner => banner.id === middle.id)?.draft).toBe(true);

    const capped = ads.banners.find(banner => banner.position === "right")!.id;
    expect((await patch({ action: "save", id: capped,
      banner: { ...creative, placement: placements.right, maxClicks: 1 } })).status).toBe(200);
    expect((await postEvent(capped, "view")).status).toBe(204);
    const concurrent = await Promise.all([postEvent(capped, "click"), postEvent(capped, "click")]);
    expect(concurrent.map(response => [response.status, response.headers.get("X-Ad-Unavailable")]))
      .toEqual([[204, "1"], [204, "1"]]);
    expect((await adsWorkspace()).stats[capped]).toEqual({ views: 1, clicks: 1 });
    const cappedReport = await (await summary(`?days=7&breakdown=1&bannerId=${capped}`, token)).json();
    expect(performanceReport(cappedReport).totals).toEqual({ views: 1, clicks: 1, ctr: 1 });
    expect((await publicAds(context)).banners).toHaveLength(0);

    const stale = (await adsWorkspace()).revision;
    expect((await patch({ action: "trash_all", confirmation: "HAPUS" })).status).toBe(200);
    expect((await publicAds(context)).banners).toHaveLength(0);
    const archived = await adsWorkspace();
    expect(archived.trash).toHaveLength(4);
    expect(archived.stats[tracked]).toEqual(counts);
    expect((await patch({ action: "empty_trash", revision: stale, confirmation: "HAPUS" })).status).toBe(409);
    expect((await patch({ action: "restore", ids: [tracked, middle.id] })).status).toBe(200);
    expect((await readAds()).banners).toHaveLength(2);
    expect((await readAds()).banners.every(b => !b.enabled && !b.draft)).toBe(true);
    expect((await publicAds(context)).banners).toHaveLength(0);
    expect((await adsWorkspace()).stats[tracked]).toEqual(counts);
    expect((await patch({ action: "trash", ids: [tracked, middle.id] })).status).toBe(200);
    expect((await adsWorkspace()).trash).toHaveLength(4);
    expect((await patch({ action: "purge", ids: [tracked, middle.id], confirmation: true })).status).toBe(200);
    expect(await db.select().from(adBannerDailyStats).where(eq(adBannerDailyStats.bannerId, tracked))).toHaveLength(0);
    expect((await adsWorkspace()).trash).toHaveLength(2);
    expect((await adsWorkspace()).stats[tracked]).toBeUndefined();
    await trackAd({ ...context, id: tracked, event: "click" }, { ipHash: "fixture", userAgent: null });
    expect((await adsWorkspace()).stats[tracked]).toBeUndefined();
    const current = await adsWorkspace();
    expect((await patch({ action: "empty_trash", revision: current.revision, confirmation: "hapus" })).status).toBe(400);
    expect((await patch({ action: "empty_trash", revision: current.revision, confirmation: "HAPUS" })).status).toBe(200);
    expect((await adsWorkspace()).trash).toHaveLength(0);
  } finally {
    await closePool();
    await container.stop();
    vi.unstubAllEnvs();
  }
}, 120000);
