import { expect, test } from "@playwright/test";

test("tema terang bawaan dan pilihan manual bertahan antarhalaman", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  await expect(page.getByRole("banner").getByRole("link", { name: "Blog Dashboard" })).toBeVisible();
  await expect(page.locator("html")).toHaveCSS("color-scheme", "light");
  await expect(page.locator("[data-blog-theme] .theme-moon")).toBeVisible();
  await expect(page.locator("[data-blog-theme] .theme-sun")).toBeHidden();
  await page.getByRole("button", { name: "Ganti tema" }).click();
  await expect(page.locator("html")).toHaveCSS("color-scheme", "dark");
  await expect(page.locator("[data-blog-theme] .theme-sun")).toBeVisible();
  await expect(page.locator("[data-blog-theme] .theme-moon")).toBeHidden();
  await page.reload();
  await expect(page.locator("html")).toHaveCSS("color-scheme", "dark");
  await page.getByRole("navigation", { name: "Navigasi utama" }).getByRole("link", { name: "Portofolio", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Portofolio", exact: true })).toBeVisible();
  await expect(page.locator("html")).toHaveCSS("color-scheme", "dark");
});

test("pencarian inline tetap bisa digunakan pada layar kecil", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const navbar = page.getByRole("navigation", { name: "Navigasi utama" });
  for (const width of [390, 820, 1280, 390]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
  await expect(page.getByRole("contentinfo").getByRole("link", { name: "Feedback" })).toHaveAttribute("href", "/feedback");
  expect(await navbar.getByRole("link").allTextContents()).toEqual(["Artikel", "Tentang", "Portofolio", "Feedback", "Mau Iklan"]);
  const input = page.getByPlaceholder("Cari artikel / blog");
  await expect(input).toBeVisible();
  await input.fill("uji");
  await page.getByRole("button", { name: "Hapus kata kunci" }).click();
  await expect(input).toHaveValue("");
  await expect(input).toBeFocused();
  await input.fill("artikel");
  await input.press("Enter");
  await expect(page).toHaveURL(/\/search\?q=artikel$/);
});
