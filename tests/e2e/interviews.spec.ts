import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { eq } from "drizzle-orm";
import { closePool, getDb } from "../../src/db/client";
import { interviewQuestions, permissions, sessions, userPermissions, users } from "../../src/db/schema";
import { digest, newToken } from "../../src/server/auth/crypto";

const database = process.env.TEST_DATABASE_URL;
test.skip(!database, "Memerlukan database test lokal dengan migrasi terbaru");

for (const { width, theme } of [
  { width: 1280, theme: "light" },
  { width: 390, theme: "dark" },
] as const) {
  test(`aksi Interview tetap kompak dan bisa dipakai pada ${width}px / ${theme}`, async ({ page, context }) => {
    process.env.DATABASE_URL = database;
    const db = getDb();
    const id = randomUUID();
    const slug = "interview-e2e-" + id;
    const question = "Pertanyaan E2E " + id;
    const [user] = await db.insert(users).values({ name: "Editor Interview", email: id + "@example.com" }).returning();
    try {
      await db.insert(permissions).values({ code: "taxonomy:manage", description: "Manage taxonomy" }).onConflictDoNothing();
      await db.insert(userPermissions).values({ userId: user.id, permission: "taxonomy:manage" });
      await db.insert(interviewQuestions).values({
        id, slug, question, category: "E2E", level: "junior", shortAnswer: "Jawaban singkat", fullAnswer: "Jawaban lengkap",
      });
      const token = newToken();
      await db.insert(sessions).values({ id: digest(token), userId: user.id, expiresAt: new Date(Date.now() + 3600_000) });
      await context.addCookies([{
        name: "__Host-riko-session", value: token, domain: "127.0.0.1", path: "/", secure: true, httpOnly: true, sameSite: "Lax",
      }]);

      await page.setViewportSize({ width, height: 844 });
      await page.emulateMedia({ colorScheme: theme });
      await page.goto("/admin/interviews");
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      const table = page.getByRole("table", { name: "Daftar interview" });
      const row = table.getByRole("row").filter({ hasText: question });
      const actions = row.getByRole("cell").last();
      const buttons = actions.getByRole("button");
      await expect(buttons).toHaveCount(4);
      for (const [index, name] of ["Edit", "Terbitkan", "Jadikan unggulan", "Aksi lainnya"].entries()) {
        await expect(buttons.nth(index)).toHaveAccessibleName(name);
      }
      expect(await buttons.evaluateAll(elements => {
        const boxes = elements.map(element => element.getBoundingClientRect());
        return boxes.every(box => box.width === 32 && box.height === 32 && box.top === boxes[0].top);
      })).toBe(true);

      const star = row.getByRole("button", { name: "Jadikan unggulan" });
      await expect(star.locator("svg")).toHaveCSS("fill", "none");
      await star.click();
      const featured = row.getByRole("button", { name: "Hapus dari unggulan" });
      await expect(featured).toHaveAttribute("aria-pressed", "true");
      await expect(featured.locator("svg")).not.toHaveCSS("fill", "none");
      await row.getByRole("button", { name: "Terbitkan" }).click();
      await expect(row.getByRole("button", { name: "Tarik ke draf" })).toBeEnabled();

      const more = row.getByRole("button", { name: "Aksi lainnya" });
      const menu = page.getByRole("group", { name: "Aksi lainnya" });
      await more.click();
      await expect(menu).toBeInViewport({ ratio: 1 });
      await expect(table.getByRole("group", { name: "Aksi lainnya" })).toHaveCount(0);
      await expect(menu.getByRole("link", { name: "Lihat" })).toHaveAttribute("href", "/interview#" + slug);
      const duplicate = menu.getByRole("button", { name: "Duplikat" });
      await expect(duplicate).toBeFocused();
      await duplicate.press("ArrowDown");
      const order = menu.getByRole("button", { name: "Atur urutan", exact: true });
      await expect(order).toHaveAccessibleDescription("0");
      await expect(order).toBeFocused();
      await order.press("Enter");

      const dialog = page.getByRole("dialog", { name: "Atur urutan" });
      await expect(menu).toBeHidden();
      const input = dialog.getByRole("spinbutton", { name: "Urutan" });
      await expect(input).toBeFocused();
      await expect(input).toHaveValue("0");
      await input.fill("17");
      await input.press("Enter");
      await expect(dialog).toBeHidden();
      await expect(more).toBeFocused();

      await more.click();
      await expect(order).toHaveAccessibleDescription("17");
      await duplicate.press("Escape");
      await expect(menu).toBeHidden();
      await expect(more).toBeFocused();

      await more.click();
      await duplicate.click();
      const duplicateDialog = page.getByTestId("interviews-form-dialog");
      await expect(duplicateDialog.getByTestId("interviews-slug-input")).toHaveValue(slug + "-copy");
      await duplicateDialog.getByRole("button", { name: "Tutup" }).click();
      await expect(more).toBeFocused();

      await more.click();
      await menu.getByRole("button", { name: "Hapus", exact: true }).click();
      const confirmation = page.getByRole("dialog", { name: "Hapus item?" });
      await expect(confirmation).toContainText(question);
      await confirmation.getByRole("button", { name: "Batal" }).click();
      await expect(more).toBeFocused();
      await expect(row).toBeVisible();
    } finally {
      try {
        await db.delete(interviewQuestions).where(eq(interviewQuestions.id, id));
        await db.delete(users).where(eq(users.id, user.id));
      } finally {
        await closePool();
      }
    }
  });
}
