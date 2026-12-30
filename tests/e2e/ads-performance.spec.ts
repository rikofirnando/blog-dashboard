import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { eq, inArray } from "drizzle-orm";
import { expect, test } from "@playwright/test";
import { formatPerformanceDate } from "../../src/app/admin/ads/performance-data";
import { closePool, getDb } from "../../src/db/client";
import { adBannerDailyStats, sessions, siteSettings, users } from "../../src/db/schema";
import { recentJakartaDates } from "../../src/lib/ads-dates";
import { digest, newToken } from "../../src/server/auth/crypto";

const inventoryKey = "article.ads";
const startKey = "article.ads.dailyStatsStartedAt";
const fixtureIds = Array.from({ length: 8 }, () => randomUUID());
const token = newToken();
let account: string | undefined;
let savedStart: unknown;
let inventoryCreated = false;

test.skip(!process.env.TEST_DATABASE_URL, "Memerlukan PostgreSQL test dengan migrasi terbaru");

test.beforeAll(async () => {
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
  const db = getDb();
  const dates = recentJakartaDates(new Date(), 16);
  const [start] = await db.select().from(siteSettings).where(eq(siteSettings.key, startKey));
  if (!start) throw new Error("Jalankan migrasi pada database test sebelum menjalankan Playwright.");
  savedStart = start.value;
  const banners = fixtureIds.map((id, index) => ({
    id, name: index === 0 ? "Kampanye jaringan dan infrastruktur" : `Kampanye ${index + 1}`,
    position: ["top", "middle", "bottom", "right"][index % 4],
    kind: "promo", headline: "Kampanye uji", description: "Data lokal", cta: "Baca",
    enabled: true, url: "https://example.org", duration: { days: 1, hours: 0, minutes: 0 },
    expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
  }));
  const [inventory] = await db.insert(siteSettings).values({
    key: inventoryKey, value: {
      enabled: true, slots: { top: true, middle: true, bottom: true, right: true }, interval: 5, closeClicks: 1, banners,
    },
  }).onConflictDoNothing().returning();
  if (!inventory) throw new Error("Fixture visual memerlukan database test tanpa inventaris banner.");
  inventoryCreated = true;
  await db.update(siteSettings).set({ value: dates[0] + "T00:00:00+07:00" }).where(eq(siteSettings.key, startKey));
  await db.insert(adBannerDailyStats).values(dates.flatMap((date, day) => fixtureIds.map((bannerId, index) => ({
    bannerId, date, views: (8 - index) * (day % 4 + 2), clicks: day % 3,
  }))));
  const [user] = await db.insert(users).values({
    name: "QA Performa Iklan", email: randomUUID() + "@example.com", isSuperAdmin: true, totpEnabled: true,
  }).returning();
  account = user.id;
  await db.insert(sessions).values({ id: digest(token), userId: account, expiresAt: new Date(Date.now() + 3_600_000) });
});

test.afterAll(async () => {
  if (!process.env.TEST_DATABASE_URL) return;
  const db = getDb();
  try {
    if (account) await db.delete(users).where(eq(users.id, account));
    if (inventoryCreated) {
      await db.delete(adBannerDailyStats).where(inArray(adBannerDailyStats.bannerId, fixtureIds));
      await db.delete(siteSettings).where(eq(siteSettings.key, inventoryKey));
      await db.update(siteSettings).set({ value: savedStart }).where(eq(siteSettings.key, startKey));
    }
  } finally { await closePool(); }
});

for (const theme of ["light", "dark"] as const) {
  for (const [width, height] of [[1280, 720], [1920, 1080], [390, 844]] as const) {
    test.describe(`${theme} ${width}x${height}`, () => {
      test.use({ hasTouch: width === 390 });
      test(`Performa banner: ${theme} ${width}x${height}`, async ({ page, context }, testInfo) => {
        await page.setViewportSize({ width, height });
        await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
        await page.addInitScript(selected => localStorage.setItem("theme", selected), theme);
        await context.addCookies([{
          name: "__Host-riko-session", value: token, domain: "127.0.0.1", path: "/", secure: true, httpOnly: true, sameSite: "Lax",
        }]);
        await page.goto("/admin/ads?days=7");
        await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
        const card = page.getByTestId("ads-performance-card");
        const trend = page.getByTestId("ads-performance-trend-chart");
        await expect(trend.locator(".recharts-area-curve")).toBeVisible();
        await expect(card.getByTestId("ads-performance-share-chart").locator(".recharts-pie-sector")).toHaveCount(4);
        await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
        const plot = trend.locator(".recharts-wrapper");
        const pointer = { position: { x: 104, y: 90 } };
        if (width === 390) await plot.tap(pointer);
        else await plot.hover(pointer);
        const tooltip = trend.locator(".recharts-tooltip-wrapper");
        await expect(tooltip).toBeVisible();
        const response = await page.request.get("/api/admin/ads?days=7&breakdown=1");
        expect(response.ok()).toBe(true);
        const { daily } = await response.json();
        const tooltipDate = await tooltip.locator(".recharts-tooltip-label").textContent();
        const day = daily.find((row: { date: string }) => formatPerformanceDate(row.date) === tooltipDate);
        expect(day).toBeDefined();
        const format = new Intl.NumberFormat("id-ID");
        await expect(tooltip).toContainText(format.format(day.counts.views));
        const bounds = await tooltip.boundingBox();
        expect(bounds?.x).toBeGreaterThanOrEqual(0);
        expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width);
        await trend.screenshot({ path: testInfo.outputPath(`tooltip-${theme}-${width}x${height}.png`), animations: "disabled" });
        await card.screenshot({ path: testInfo.outputPath(`ads-${theme}-${width}x${height}.png`), animations: "disabled" });

        if (theme !== "light" || width !== 1280) return;
        await plot.focus();
        await plot.press("ArrowRight");
        await expect(tooltip).toBeVisible();
        await card.getByTestId("ads-performance-data-button").click();
        const dailyTable = card.getByRole("table", { name: "Tren harian" });
        const latest = daily.at(-1);
        await expect(dailyTable.getByRole("row").last().getByRole("cell").nth(0)).toHaveText(format.format(latest.counts.views));
        await expect(dailyTable.getByRole("row").last().getByRole("cell").nth(1)).toHaveText(format.format(latest.counts.clicks));
        const [download] = await Promise.all([page.waitForEvent("download"), card.getByTestId("ads-performance-csv-button").click()]);
        expect(await readFile((await download.path())!, "utf8")).toContain('"Tren harian"');
        await card.getByTestId("ads-performance-ranking-chart").getByRole("button").first().click();
        const bannerTable = page.getByRole("table", { name: "Banner iklan" });
        await expect(bannerTable.locator("tbody tr")).toHaveCount(1);
        await page.getByTestId("ads-banner-clear-filter-button").click();
        await expect(bannerTable.locator("tbody tr")).toHaveCount(8);
        await card.getByTestId("ads-performance-period-select").selectOption("30");
        await expect(page).toHaveURL(/[?&]days=30/);
        await expect(dailyTable.getByRole("row")).toHaveCount(31);
        await card.getByTestId("ads-performance-position-select").selectOption("top");
        await expect(card.getByText("Perlu minimal dua posisi dengan tayangan.")).toBeVisible();
        await page.route("**/api/admin/ads?**", route => route.fulfill({ status: 503 }), { times: 1 });
        await card.getByTestId("ads-performance-period-select").selectOption("90");
        const retry = card.getByTestId("ads-performance-retry-button");
        await expect(retry).toBeVisible();
        await retry.click();
        await expect(dailyTable.getByRole("row")).toHaveCount(91);
      });
    });
  }
}
