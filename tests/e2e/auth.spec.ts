import { chooseSingleSelect } from "../support/single-select";
import sharp from "sharp";
import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { permissions, posts, sessions, userPermissions, users } from "../../src/db/schema";
import { expect, test } from "@playwright/test";
import { generate } from "otplib";
import { closePool, getDb } from "../../src/db/client";
import { digest, newToken } from "../../src/server/auth/crypto";
import { bootstrapAdmin } from "../../src/server/services/bootstrap-admin";

test("Super Admin menerima undangan, menyiapkan TOTP, dan membuka manajemen pengguna", async ({ page }) => {
  const url = process.env.TEST_DATABASE_URL;
  test.skip(!url, "Memerlukan PostgreSQL test kosong dengan migrasi terbaru");
  process.env.DATABASE_URL = url;
  const id = randomUUID();
  const email = `super-${id}@example.com`;
  const reviewer = `review-${id}@example.com`;
  const tester = `Tester ${id}`;
  try {
    const password = "Password for browser test only";
    const token = await bootstrapAdmin(getDb(), email);
    expect(token).toBeTruthy();
    await page.goto(`/admin/invite?token=${token}`);
    await page.getByLabel("Kata sandi baru").fill(password);
    await page.getByLabel("Konfirmasi kata sandi").fill(password);
    await page.getByRole("button", { name: "Simpan kata sandi" }).click();
    await expect(page).toHaveURL(/\/admin\/login$/);

    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Kata sandi").fill(password);
    await page.getByRole("button", { name: "Masuk", exact: true }).click();
    const key = page.locator("code").first();
    await expect(key).toHaveText(/^[A-Z2-7]+$/);
    const code = await generate({ secret: (await key.textContent())! });
    await page.getByLabel("Kode autentikator").fill(code);
    await page.getByRole("button", { name: "Verifikasi" }).click();
    await expect(page).toHaveURL(/\/admin\/profile$/);
    await expect(page.getByRole("heading", { name: "Profil saya" })).toBeVisible();
    const topbar = page.locator("header").filter({ has: page.getByRole("heading", { name: "Profil saya" }) });
    const side = page.getByRole("complementary", { name: "Sidebar" });
    await expect(side.getByRole("button", { name: "Keluar", exact: true })).toBeVisible();
    await expect(side.getByRole("button", { name: /Informasi/ })).toHaveCount(0);
    await side.getByRole("link", { name: "Export", exact: true }).click();
    await expect(page.locator("header").getByRole("button", { name: "Informasi halaman" })).toBeVisible();
    await page.goto("/admin/profile");
    await topbar.getByRole("button", { name: "Bahasa", exact: true }).click();
    await page.getByRole("button", { name: "English", exact: true }).click();
    await expect(page.getByRole("heading", { name: "My profile" })).toBeVisible();
    await page.getByRole("button", { name: "Language", exact: true }).click();
    await page.getByRole("button", { name: "Bahasa Indonesia" }).click();
    const theme = page.getByRole("button", { name: "Ganti tema" });
    await theme.click();
    await expect(theme).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await theme.click();

    const viewport = page.viewportSize()!;
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: "Buka navigasi" }).click();
    const drawer = page.getByRole("dialog", { name: "Blog Dashboard" });
    await expect(drawer.getByRole("link", { name: "Artikel", exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();
    await page.setViewportSize(viewport);
    await page.getByRole("button", { name: "Profil", exact: true }).click();
    await page.getByRole("button", { name: "Edit profil" }).last().click();
    const editor = page.getByRole("dialog", { name: "Edit profil" });
    await editor.getByLabel("Nama lengkap").fill("Riko E2E");
    await editor.getByLabel("Bio").fill("Menulis panduan dashboard.");
    await editor.getByLabel("Nomor telepon").fill("+62 812 3456");
    await editor.getByLabel("Instagram").fill("https://www.instagram.com/riko");
    await editor.getByLabel("Twitter / X").fill("https://x.com/riko");
    await editor.getByLabel("Website").fill("https://blog.learnwithriko.my.id");
    await chooseSingleSelect(editor.getByRole("combobox", { name: "Keahlian", exact: true }), { label: "Playwright" });
    await editor.getByPlaceholder("Tambah skill custom...").fill("SQL");
    await editor.getByRole("button", { name: "Tambah skill custom", exact: true }).click();
    await editor.getByLabel("Ganti Foto Profil").setInputFiles({
      name: "avatar.png", mimeType: "image/png",
      buffer: await sharp({ create: { width: 20, height: 20, channels: 3, background: "#0284c7" } }).png().toBuffer(),
    });
    await expect(editor.locator('img[src^="blob:"]')).toBeVisible();
    await editor.getByRole("button", { name: "Simpan", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Riko E2E" })).toBeVisible();
    await expect(page.getByText("Playwright", { exact: true })).toBeVisible();
    await expect(editor).toBeHidden();
    await expect(page.locator('img[src^="data:image/webp;base64,"]').first()).toBeVisible();
    await expect(page.getByRole("link", { name: "Twitter / X" })).toHaveAttribute("href", "https://x.com/riko");


    await page.getByRole("link", { name: "Pengguna" }).click();
    await expect(page.getByRole("heading", { name: "Pengguna", exact: true })).toBeVisible();
    const originalViewport = page.viewportSize();
    const inviteButton = page.getByRole("button", { name: "Undang pengguna", exact: true });
    const usersTable = page.getByRole("region", { name: "Daftar pengguna" }).getByRole("table");
    const inviteDrawer = page.getByRole("dialog", { name: "Undang pengguna", exact: true });
    for (const mode of ["light", "dark"]) {
      await page.setViewportSize({ width: 1280, height: 720 });
      if (await page.locator("html").getAttribute("data-theme") !== mode) await theme.click();
      await expect(page.locator("html")).toHaveAttribute("data-theme", mode);
      for (const viewport of [{ width: 1280, height: 720 }, { width: 390, height: 844 }]) {
        await page.setViewportSize(viewport);
        await expect(usersTable).toBeVisible();
        if (viewport.width === 1280) await expect(usersTable.getByRole("row").nth(1)).toBeInViewport();
        await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
        await inviteButton.focus();
        await page.keyboard.press("Enter");
        await expect(inviteDrawer).toBeVisible();
        await inviteDrawer.getByRole("button", { name: "Buat undangan" }).focus();
        await page.keyboard.press("Tab");
        await expect(inviteDrawer.getByLabel("Nama")).toBeFocused();
        await page.keyboard.press("Escape");
        await expect(inviteDrawer).toBeHidden();
        await expect(inviteButton).toBeFocused();
      }
    }
    if (originalViewport) await page.setViewportSize(originalViewport);
    await inviteButton.click();
    const form = inviteDrawer.locator("form");
    await form.getByLabel("Nama").fill("Reviewer E2E");
    await form.getByLabel("Email").fill(reviewer);
    await chooseSingleSelect(form.getByRole("combobox", { name: "Preset peran", exact: true }), "Reviewer");
    await expect(form.getByRole("checkbox", { name: /post:read/ })).toBeChecked();
    await form.getByRole("button", { name: "Buat undangan" }).click();
    await expect(page.getByLabel("Tautan sekali pakai")).toHaveValue(/\/admin\/invite\?token=/);
    await page.getByRole("tab", { name: "Akun uji", exact: true }).click();
    await page.locator("summary").getByText("Buat akun uji", { exact: true }).click();
    const dummy = page.locator("form").filter({ has: page.getByRole("button", { name: "Buat akun uji" }) });
    await dummy.getByLabel("Nama", { exact: true }).fill(tester);
    await chooseSingleSelect(dummy.getByRole("combobox", { name: "Preset peran", exact: true }), "Reviewer");
    await dummy.getByRole("button", { name: "Buat akun uji" }).click();
    await expect(page.getByText(tester, { exact: true })).toBeVisible();
    await page.getByLabel("Aksi " + tester, { exact: true }).click();
    const toggle = page.getByRole("switch", { name: "Status aktif " + tester });
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-checked", "false");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-checked", "true");
    await page.getByRole("button", { name: "Simulasikan Role / Uji Akses" }).click();
    await expect(page.getByRole("dialog").getByText("Melihat semua artikel dan draf")).toBeVisible();
    await page.getByRole("dialog").getByRole("button", { name: "Tutup" }).click();
    await page.getByRole("button", { name: "Profil", exact: true }).click();
    await page.getByRole("group", { name: "Profil", exact: true }).getByRole("button", { name: "Keluar", exact: true }).click();
    await expect(page).toHaveURL(/\/admin\/login$/);
  } finally {
    try {
      await getDb().delete(users).where(inArray(users.email, [email, reviewer]));
      await getDb().delete(users).where(eq(users.name, tester));
    } finally {
      await closePool();
    }
  }
});

test("Profil: tab, keyboard, dan layout responsif dalam dua tema", async ({ page, context }) => {
  const url = process.env.TEST_DATABASE_URL;
  test.skip(!url, "Memerlukan PostgreSQL tes kosong dengan migrasi terbaru");
  process.env.DATABASE_URL = url;
  const db = getDb();
  const [user] = await db.insert(users).values({
    name: "Pembaca Browser", email: randomUUID() + "@example.com",
  }).returning({ id: users.id });
  try {
    const token = newToken();
    await db.insert(sessions).values([
      { id: digest(token), userId: user.id, expiresAt: new Date(Date.now() + 3_600_000) },
      {
        id: digest(newToken()), userId: user.id, expiresAt: new Date(Date.now() + 3_600_000),
        userAgent: "Mozilla/5.0 (X11; Linux x86_64; rv:162.0) Gecko/20100101 Firefox/162.0",
      },
    ]);
    await db.insert(permissions).values({ code: "post:create", description: "Tulis artikel" }).onConflictDoNothing();
    await db.insert(userPermissions).values({ permission: "post:create", userId: user.id });
    await context.addCookies([{
      name: "__Host-riko-session", value: token, domain: "127.0.0.1", path: "/",
      secure: true, httpOnly: true, sameSite: "Lax",
    }]);
    const article = await page.request.post("/api/admin/posts", {
      headers: { Origin: "http://127.0.0.1:3100" }, data: { title: "Draf pertama" },
    });
    expect(article.status()).toBe(201);
    await page.goto("/admin/profile");
    await expect(page.getByRole("button", { name: "Lengkapi profil" })).toBeVisible();
    const theme = page.getByRole("button", { name: "Ganti tema" });
    const profileTabs = page.getByRole("tablist", { name: "Bagian profil" });
    const profilePanel = page.getByRole("tabpanel");
    for (const mode of ["light", "dark"]) {
      if (await page.locator("html").getAttribute("data-theme") !== mode) await theme.click();
      await expect(page.locator("html")).toHaveAttribute("data-theme", mode);
      for (const size of [{ width: 1280, height: 720 }, { width: 390, height: 844 }]) {
        await page.setViewportSize(size);
        await profileTabs.getByRole("tab", { name: "Profil", exact: true }).focus();
        await page.keyboard.press("ArrowRight");
        await expect(profileTabs.getByRole("tab", { name: "Artikel saya" })).toBeFocused();
        await page.keyboard.press("Enter");
        await expect(page).toHaveURL(/tab=articles/);
        await expect(profilePanel.getByRole("heading", { name: "Artikel saya" })).toBeVisible();
        await expect(profilePanel.getByRole("link", { name: /^Draf/ })).toHaveAttribute("aria-current", "page");
        await expect(profilePanel.getByText("Draf pertama", { exact: true })).toBeVisible();
        await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        await profileTabs.getByRole("tab", { name: "Keamanan" }).click();
        await expect(page).toHaveURL(/tab=security/);
        await expect(profilePanel.getByRole("heading", { name: "Sesi aktif" })).toBeVisible();
        await expect(profilePanel.getByText("Firefox 162 · Linux")).toBeVisible();
        await expect(profilePanel.getByText("Sesi ini", { exact: true })).toBeVisible();
        await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        await profileTabs.getByRole("tab", { name: "Profil", exact: true }).click();
        await expect(profilePanel).toBeVisible();
        await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

        const editProfile = page.locator('[data-tour="profile-edit"]');
        await editProfile.focus();
        await page.keyboard.press("Enter");
        const dialog = page.getByTestId("profil-edit-dialog");
        await expect(dialog).toBeVisible();
        await dialog.getByRole("button", { name: "Simpan", exact: true }).focus();
        await page.keyboard.press("Tab");
        await expect(page.getByTestId("profil-edit-dialog-close-button")).toBeFocused();
        await page.keyboard.press("Escape");
        await expect(dialog).toBeHidden();
        await expect(editProfile).toBeFocused();
      }
    }
    await theme.click();
    await profileTabs.getByRole("tab", { name: "Keamanan" }).click();
    await profilePanel.getByRole("button", { name: "Akhiri sesi" }).click();
    const confirmation = page.getByTestId("profil-keamanan-dialog");
    await expect(confirmation).toContainText("Firefox 162 · Linux");
    await confirmation.getByRole("button", { name: "Batal" }).click();
    await expect(profilePanel.getByRole("button", { name: "Akhiri sesi" })).toBeFocused();
    await profilePanel.getByRole("button", { name: "Akhiri sesi" }).click();
    await confirmation.getByRole("button", { name: "Akhiri sesi" }).click();
    await expect(profilePanel.getByText("Firefox 162 · Linux")).toBeHidden();
  } finally {
    await db.delete(posts).where(eq(posts.authorId, user.id));
    await db.delete(users).where(eq(users.id, user.id));
    await closePool();
  }
});
