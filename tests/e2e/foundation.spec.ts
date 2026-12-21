import { expect, test } from "@playwright/test";

test("tema mengikuti sistem sampai pembaca memilih sendiri", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  await expect(page.getByTestId("public-site-header").getByRole("link", { name: /Learn with Riko/ })).toBeVisible();
  await expect(page.locator("html")).toHaveCSS("color-scheme", "dark");
  await expect(page.locator("[data-blog-theme] .theme-sun")).toHaveCSS("opacity", "1");
  await page.getByRole("button", { name: "Ganti tema" }).click();
  await expect(page.locator("html")).toHaveCSS("color-scheme", "light");
  await expect(page.locator("[data-blog-theme] .theme-moon")).toHaveCSS("opacity", "1");
  await page.reload();
  await expect(page.locator("html")).toHaveCSS("color-scheme", "light");
  await page.getByRole("navigation", { name: "Navigasi utama" }).getByRole("link", { name: "Tentang", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Tentang Blog Ini", exact: true })).toBeVisible();
  await expect(page.locator("html")).toHaveCSS("color-scheme", "light");
});

test("pencarian di dock dapat digunakan pada layar kecil", async ({ page }) => {
  await page.goto("/");
  for (const width of [375, 1024, 1280, 1440, 375]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
  await expect(page.getByTestId("public-site-footer").getByRole("link", { name: "Feedback", exact: true })).toHaveAttribute("href", "/feedback");
  await page.getByLabel("Menu navigasi").click();
  const navbar = page.getByRole("navigation", { name: "Navigasi utama" });
  for (const name of ["Beranda", "Artikel", "Latihan", "Tentang", "Feedback", "Mau Iklan"]) {
    await expect(navbar.getByRole("link", { name, exact: true })).toBeVisible();
  }
  await expect(page.getByTestId("public-drawer-search")).toBeVisible();
  await page.getByTestId("public-search-trigger").click();
  const input = page.getByTestId("public-header-search").getByRole("searchbox");
  await expect(input).toBeFocused();
  await input.fill("uji");
  await page.getByTestId("public-header-search").getByRole("button", { name: "Hapus kata kunci" }).click();
  await expect(input).toHaveValue("");
  await expect(input).toBeFocused();
  await input.fill("artikel");
  await input.press("Enter");
  await expect(page).toHaveURL(/\/search\?q=artikel$/);
});
