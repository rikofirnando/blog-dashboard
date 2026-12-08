import { expect, test } from "@playwright/test";

test("tema terang bawaan dan pilihan manual bertahan antarhalaman", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  await expect(page.getByRole("banner").getByRole("link", { name: "Blog Dashboard" })).toBeVisible();
  await expect(page.locator("html")).toHaveCSS("color-scheme", "light");
  await page.getByRole("button", { name: "Ganti tema" }).click();
  await expect(page.locator("html")).toHaveCSS("color-scheme", "dark");
  await page.reload();
  await expect(page.locator("html")).toHaveCSS("color-scheme", "dark");
  await page.getByRole("link", { name: "Portofolio", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Portofolio", exact: true })).toBeVisible();
  await expect(page.locator("html")).toHaveCSS("color-scheme", "dark");
});

test("pencarian navbar melebar sejajar dengan Portofolio dan mendukung hapus serta Enter", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const navbar = page.getByRole("navigation", { name: "Navigasi utama" });
  const before = await navbar.boundingBox();
  await navbar.getByRole("button", { name: "Buka pencarian artikel" }).click();
  const input = navbar.getByPlaceholder("Cari artikel / blog");
  await expect(input).toBeFocused();
  const portfolio = await navbar.getByRole("link", { name: "Portofolio" }).boundingBox();
  const search = await input.boundingBox();
  expect(Math.abs(portfolio!.y - search!.y)).toBeLessThan(10);
  expect(search!.x).toBeGreaterThan(portfolio!.x + portfolio!.width);
  expect((await navbar.boundingBox())!.height).toBe(before!.height);
  await input.fill("uji");
  await navbar.getByRole("button", { name: "Hapus kata kunci" }).click();
  await expect(input).toHaveValue("");
  await input.fill("artikel");
  await input.press("Enter");
  await expect(page).toHaveURL(/\/search\?q=artikel$/);
});
