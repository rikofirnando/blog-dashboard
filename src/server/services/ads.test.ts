import { readFile } from "node:fs/promises";
import { PostgreSqlContainer } from "@testcontainers/postgresql";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { expect, it, vi } from "vitest";
import { PATCH } from "../../app/api/admin/ads/route";
import { closePool, getDb, getPool } from "../../db/client";
import { adBannerStats, sessions, siteSettings, users } from "../../db/schema";
import { placements, type AdSettings } from "../../lib/ads-input";
import { digest, newToken } from "../auth/crypto";
import { adsWorkspace, publicAds, readAds, trackAd } from "./ads";

it("memigrasikan iklan lama, memeriksa akses dan mengelola empat slot dengan statistik", async () => {
  const container = await new PostgreSqlContainer("postgres:16-alpine").start();
  try {
    vi.stubEnv("DATABASE_URL", container.getConnectionUri());
    vi.stubEnv("APP_URL", "https://blog.test");
    vi.stubEnv("AUTH_SECRET", newToken());
    const db = getDb();
    await migrate(db, { migrationsFolder: "./drizzle" });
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
    const remove = { action: "trash", ids: [id] };
    expect((await patch(remove)).status).toBe(401);
    const [user] = await db.insert(users).values({ name: "Admin", email: "test@example.org", totpEnabled: true }).returning();
    await db.insert(sessions).values({ id: digest(token), userId: user.id, expiresAt: new Date(Date.now() + 3600000) });
    expect((await patch(remove)).status).toBe(403);
    await db.update(users).set({ isSuperAdmin: true });
    expect((await patch(remove, token, "https://other.test")).status).toBe(403);
    expect((await patch(remove)).status).toBe(200);
    expect((await readAds()).banners).toHaveLength(0);
    expect((await db.select().from(adBannerStats))[0]?.deletedAt).toBeInstanceOf(Date);
    expect((await patch({ action: "restore", ids: [id] })).status).toBe(200);
    expect((await readAds()).banners[0]?.enabled).toBe(false);
    expect((await patch({ action: "trash_all", confirmation: "hapus" })).status).toBe(400);
    expect((await patch(remove)).status).toBe(200);
    expect((await patch({ action: "purge", ids: [id] })).status).toBe(200);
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
    const ads = await publicAds(context);
    expect(ads.banners.map(item => item.placement)).toEqual(Object.values(placements));
    expect(ads.afterParagraph).toBe(3);
    const middle = ads.banners[1]!;
    const updated: AdSettings = await (await patch({ action: "save", id: middle.id,
      banner: { ...creative, placement: placements.middle, draft: true } })).json();
    expect(updated.banners[1]?.draft).toBe(true);
    expect((await publicAds(context)).banners).toHaveLength(3);
    expect((await publicAds(context)).vacancies).toContain("middle");
    for (const event of ["view", "click"] as const) {
      await trackAd({ ...context, id: ads.banners[0]!.id, event }, { ipHash: "fixture", userAgent: null });
    }
    expect(await db.select().from(adBannerStats)).toMatchObject([{ views: 1, clicks: 1 }]);
    const tracked = ads.banners[0]!.id;
    expect((await patch({ action: "disable", ids: [tracked] })).status).toBe(200);
    expect((await publicAds(context)).banners.some(b => b.id === tracked)).toBe(false);
    expect((await patch({ action: "status", status: "active", id: tracked })).status).toBe(200);
    expect((await publicAds(context)).banners.some(b => b.id === tracked)).toBe(true);
    expect((await patch({ action: "disable_all" })).status).toBe(200);
    expect((await publicAds(context)).banners).toHaveLength(0);
    expect((await readAds()).banners.find(banner => banner.id === middle.id)?.draft).toBe(true);
    const stale = (await adsWorkspace()).revision;
    expect((await patch({ action: "trash_all", confirmation: "HAPUS" })).status).toBe(200);
    expect((await publicAds(context)).banners).toHaveLength(0);
    const archived = await adsWorkspace();
    expect(archived.trash).toHaveLength(4);
    expect(archived.stats[tracked]).toEqual({ clicks: 1, views: 1 });
    expect((await patch({ action: "empty_trash", revision: stale, confirmation: "HAPUS" })).status).toBe(409);
    expect((await patch({ action: "empty_trash", revision: archived.revision, confirmation: "HAPUS" })).status).toBe(200);
    expect((await adsWorkspace()).trash).toHaveLength(0);
  } finally {
    await closePool();
    await container.stop();
    vi.unstubAllEnvs();
  }
}, 120000);
