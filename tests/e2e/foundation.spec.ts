import { expect, test } from "@playwright/test";

test("tema mengikuti sistem dan pilihan manual bertahan setelah reload", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  await expect(page.getByRole("banner").getByRole("link", { name: "Blog Dashboard" })).toBeVisible();
  await expect(page.locator("html")).toHaveCSS("color-scheme", "dark");
  await page.getByRole("button", { name: "Ganti tema" }).click();
  await expect(page.locator("html")).toHaveCSS("color-scheme", "light");
  await page.reload();
  await expect(page.locator("html")).toHaveCSS("color-scheme", "light");
});
