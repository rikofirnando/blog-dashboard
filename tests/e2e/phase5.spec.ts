import { chooseSingleSelect } from "../support/single-select";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { eq } from "drizzle-orm";
import { expect, test } from "@playwright/test";
import { closePool, getDb } from "../../src/db/client";
import { adBannerStats, categories, importJobs, media, permissions, posts, postTags, series, sessions, siteSettings, tags, userPermissions, users } from "../../src/db/schema";
import { permissionCatalog } from "../../src/lib/permissions";
import { digest, newToken } from "../../src/server/auth/crypto";

const origin = "http://127.0.0.1:3100";
const path = "/api/admin/posts";
const headers = { Origin: origin };
const enabled = !!process.env.TEST_DATABASE_URL;
test.skip(!enabled, "Memerlukan database tes kosong yang sudah dimigrasi");
test.describe.configure({ timeout: 60_000 });
let userId: string;
let categoryId: string;

test.beforeAll(async () => {
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
  const db = getDb();
  await db.insert(permissions).values(permissionCatalog.map(([code, description]) => ({ code, description }))).onConflictDoNothing();
  [{ id: userId }] = await db.insert(users).values({ name: "Pengimpor Browser", email: randomUUID() + "@example.com" }).returning();
  await db.insert(userPermissions).values(["notion:import", "post:create", "post:read", "post:update:own", "post:publish", "settings:manage", "taxonomy:manage"]
    .map((permission) => ({ permission, userId })));
  [{ id: categoryId }] = await db.insert(categories).values({ name: "Tutorial", slug: "phase5-" + randomUUID() }).returning();
});

test.beforeEach(async ({ context }) => {
  const token = newToken();
  await getDb().insert(sessions).values({ id: digest(token), userId, expiresAt: new Date(Date.now() + 3600_000) });
  await context.addCookies([{ name: "__Host-riko-session", value: token, domain: "127.0.0.1", path: "/",
    secure: true, httpOnly: true, sameSite: "Lax" }]);
});

test.afterAll(async () => {
  if (!enabled) return;
  const db = getDb();
  try {
    if (userId) {
      await db.delete(posts).where(eq(posts.authorId, userId));
      await db.delete(importJobs).where(eq(importJobs.userId, userId));
      await db.delete(media).where(eq(media.uploaderId, userId));
      await db.delete(users).where(eq(users.id, userId));
    }
    if (categoryId) await db.delete(categories).where(eq(categories.id, categoryId));
  } finally { await closePool(); }
});

test("AC-P1 lima mode dan snapshot isi preview yang sama setelah publish", async ({ page, browser }) => {
  const created = await page.request.post(path, { headers, data: { title: "Preview Browser", categoryId } });
  expect(created.status(), await created.text()).toBe(201);
  const { id } = await created.json();
  await page.goto("/admin/posts/" + id);
  const editor = page.getByRole("textbox", { name: "Isi artikel" });
  await expect(editor).toBeEditable();
  await editor.fill("Isi preview yang dihitung ulang.");
  await editor.press("Control+Alt+p");
  const dialog = page.getByRole("dialog", { name: "Preview", exact: true });
  await expect(dialog).toBeVisible();
  const iframe = page.locator('iframe[title="Live preview artikel"]');
  const frame = iframe.contentFrame();
  const articleBody = frame.locator("[data-article-body]");
  await expect(articleBody).toHaveText("Isi preview yang dihitung ulang.");
  const [previewTab] = await Promise.all([page.context().waitForEvent("page"), dialog.getByRole("button", { name: "Buka Preview" }).click()]);
  await expect(previewTab.frameLocator('iframe[title="Live preview artikel"]').getByText("Isi preview yang dihitung ulang.")).toBeVisible();
  await previewTab.close();
  const before = await articleBody.innerHTML();
  expect(before).toMatchSnapshot("article-body.html");
  await expect(iframe).toHaveAttribute("width", "1280");
  const outer = dialog.locator("[data-preview-viewport]");
  const { width, height } = (await outer.boundingBox())!;
  const sameFrame = async () => expect(await outer.boundingBox()).toMatchObject({ width, height });
  for (const zoom of ["85", "55", "100"]) {
    await chooseSingleSelect(page.getByRole("combobox", { name: "Zoom", exact: true }), zoom);
    await sameFrame();
  }
  await chooseSingleSelect(page.getByRole("combobox", { name: "Zoom", exact: true }), "70");
  await page.getByRole("button", { name: "Tablet", exact: true }).click();
  await expect(iframe).toHaveAttribute("width", "768");
  await expect(iframe).toHaveAttribute("height", "1024");
  await sameFrame();
  await page.getByRole("button", { name: "Rotasi", exact: true }).click();
  await expect(iframe).toHaveAttribute("width", "1024");
  await page.getByRole("button", { name: "Mobile", exact: true }).click();
  await page.getByRole("button", { name: "Rotasi", exact: true }).click();
  await expect(iframe).toHaveAttribute("width", "375");
  await expect(iframe).toHaveAttribute("height", "812");
  await sameFrame();
  const [mobileTab] = await Promise.all([page.context().waitForEvent("page"), dialog.getByRole("button", { name: "Buka Preview" }).click()]);
  await expect(mobileTab.locator('iframe[title="Live preview artikel"]')).toHaveAttribute("width", "375");
  await mobileTab.close();
  await page.getByRole("button", { name: "Email", exact: true }).click();
  await expect(iframe).toHaveAttribute("width", "600");
  await sameFrame();
  await expect(frame.getByRole("link", { name: "Baca Selengkapnya di Web →" })).toHaveAttribute("href", /\/p\//);
  await expect(frame.locator("table")).toHaveAttribute("style", /width: 600px/);
  await page.getByRole("button", { name: "Dark", exact: true }).click();
  await expect(frame.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.getByRole("button", { name: "Social", exact: true }).click();
  await sameFrame();
  for (const name of ["WhatsApp", "LinkedIn", "X", "Facebook", "Telegram", "Instagram", "Threads", "Discord", "TikTok", "Google Search"]) {
    await expect(frame.getByRole("heading", { name, exact: true })).toBeVisible();
  }
  await expect(frame.getByRole("heading", { name: "Facebook", exact: true }).locator("..").locator(".bg-gradient-to-br")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Tutup preview", exact: true })).toHaveCount(0);
  await expect(frame.getByText("Sampul kosong atau lebih kecil dari 1200 × 630 piksel.")).toBeVisible();
  await frame.getByRole("button", { name: "Pilih Semua", exact: true }).click();
  await expect(frame.getByRole("checkbox", { checked: true })).toHaveCount(9);
  await frame.getByRole("button", { name: "Mode Story" }).click();
  await expect(frame.locator("[data-story-card]")).toHaveCount(9);
  await expect(frame.getByRole("link", { name: "Buka artikel" }).first()).toHaveAttribute("target", "_blank");
  await page.route("**/api/admin/scheduler/social", async (route) => {
    expect(route.request().postDataJSON()).toMatchObject({ format: "story", postId: id, date: "2099-12-01", time: "14:30" });
    await route.fulfill({ status: 202, json: {} });
  });
  await frame.getByRole("button", { name: "Jadwalkan Posting Sosial" }).click();
  await frame.getByLabel("Tanggal").fill("2099-12-01");
  await frame.getByLabel("Jam dan menit (WIB)").fill("14:30");
  await frame.getByRole("button", { name: "Jadwalkan", exact: true }).click();
  await expect(frame.getByRole("status")).toHaveText("Posting sosial dijadwalkan.");
  await chooseSingleSelect(page.getByRole("combobox", { name: "Bahasa preview", exact: true }), "en");
  await expect(frame.locator("html")).toHaveAttribute("lang", "en");

  await page.getByRole("button", { name: "Share preview" }).click();
  const share = page.getByLabel("Link valid for 7 days");
  await expect(share).toHaveValue(/\/preview\//);
  const sharedUrl = await share.inputValue();
  await frame.getByRole("button", { name: "Story", exact: true }).press("Escape");
  await expect(dialog).toBeHidden();
  await page.getByRole("button", { name: "Terbitkan", exact: true }).click();
  await expect(page.getByText("Artikel terbit", { exact: true })).toBeVisible();
  const guest = await browser.newContext();
  try {
    const visitor = await guest.newPage();
    const response = await visitor.goto(sharedUrl);
    expect(response?.status()).toBe(200);
    expect(response?.headers()["x-robots-tag"]).toBe("noindex, nofollow");
    await expect(visitor.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    expect(await visitor.locator("[data-article-body]").innerHTML()).toBe(before);
    const published = await (await page.request.get(path + "/" + id)).json();
    expect(published.status).toBe("published");
    expect(published.contentHtml).toBe(before);
    const publicResponse = await visitor.goto(origin + "/p/" + published.permalink);
    expect(publicResponse?.status()).toBe(200);
    expect(await visitor.locator("[data-article-body]").innerHTML()).toBe(before);
  } finally { await guest.close(); }
});

test("AC-N1 laporan untuk entri symlink arsip yang ditolak", async ({ page }) => {
  await page.goto("/admin/import");
  await page.getByLabel("File ekspor Notion", { exact: true }).setInputFiles(resolve("tests/fixtures/notion-rejected-symlink.zip"));
  await page.getByRole("button", { name: "Impor Semua (1 file)" }).click();
  await expect(page.getByText("Arsip berisi entri dengan jalur atau jenis file yang tidak diizinkan.")).toBeVisible({ timeout: 30_000 });
});

test("AC-N2 impor ZIP melalui tus dan semua gambar termuat di iframe", async ({ page }) => {
  await page.goto("/admin/import");
  await page.getByLabel("File ekspor Notion", { exact: true }).setInputFiles([
    resolve("tests/fixtures/notion-export-sample.zip"), resolve("tests/fixtures/notion-export-part-2.zip"),
  ]);
  await page.getByRole("checkbox", { name: "ZIP merupakan bagian dari satu ekspor" }).check();
  await page.getByRole("button", { name: "Impor Semua (2 file)" }).click();
  await expect(page.getByRole("heading", { name: "Artikel dibuat (2)" })).toBeVisible({ timeout: 30_000 });
  const urls = await Promise.all(["Panduan", "Sisipan"].map((name) =>
    page.getByRole("link", { name, exact: true }).getAttribute("href")));
  for (const url of urls) {
    expect(url).toMatch(/^\/admin\/posts\//);
    await page.goto(url!);
    await page.getByRole("button", { name: "Preview", exact: true }).click();
    const image = page.frameLocator('iframe[title="Live preview artikel"]').locator("[data-article-body] img");
    await expect(image).toHaveAttribute("src", /\/uploads\/notion-import\//);
    await expect.poll(() => image.evaluate((node: HTMLImageElement) => node.complete ? node.naturalWidth : 0)).toBeGreaterThan(0);
    expect((await page.request.get((await image.getAttribute("src"))!)).status()).toBe(200);
  }
});

test("impor Markdown tunggal memakai judul YAML dan langsung membuka draf yang bisa diedit", async ({ page }) => {
  await page.goto("/admin");
  await expect(page.getByRole("link", { name: "Blog Dashboard", exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Import", exact: true }).click();
  await page.getByRole("tab", { name: "Markdown / Obsidian", exact: true }).click();
  await page.getByLabel("File Markdown atau teks").setInputFiles({
    name: "catatan.markdown", mimeType: "text/markdown",
    buffer: Buffer.from('---\r\ntitle: "Catatan: dari Obsidian"\r\n---\r\n\r\n# Bagian pertama\r\n\r\nTeks **penting**.'),
  });
  await page.getByRole("button", { name: "Impor Semua (1 file)" }).click();
  await expect(page).toHaveURL(/\/admin\/posts\/[\w-]{36}$/);
  await expect(page.getByLabel("Judul artikel")).toHaveValue("Catatan: dari Obsidian");
  const editor = page.getByRole("textbox", { name: "Isi artikel" });
  await expect(editor.locator("h2")).toHaveText("Bagian pertama");
  await expect(editor.locator("strong")).toHaveText("penting");
  await editor.fill("Draf Markdown telah diedit.");
  await page.getByRole("button", { name: "Simpan draf", exact: true }).click();
  await expect.poll(async () => {
    const record = await (await page.request.get(path + "/" + page.url().split("/").at(-1))).json();
    return [record.status, record.contentHtml];
  }).toEqual(["draft", expect.stringContaining(">Draf Markdown telah diedit.</h2>")]);
  await page.goto("/admin/import");
  await page.getByRole("tab", { name: "Markdown / Obsidian", exact: true }).click();
  const history = page.getByRole("region", { name: "Riwayat impor" });
  const row = history.getByRole("row").filter({ hasText: "catatan.markdown" });
  await expect(row).toContainText("Markdown / Obsidian");
  await expect(row).toContainText("Selesai");
  await row.getByRole("checkbox").check();
  await history.getByRole("button", { name: "Hapus Terpilih (1)" }).click();
  await page.getByRole("button", { name: "Ya, Hapus", exact: true }).click();
  await expect(row).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(row).toBeVisible();
  await expect(row.getByRole("checkbox")).toBeChecked();
  await row.getByRole("button", { name: "Hapus riwayat" }).click();
  await page.getByRole("button", { name: "Ya, Hapus", exact: true }).click();
  await expect(page.getByRole("button", { name: "Undo" })).toBeHidden({ timeout: 6500 });
  await expect(row).toHaveCount(0);
  await page.reload();
  await page.getByRole("tab", { name: "Markdown / Obsidian", exact: true }).click();
  await expect(row).toHaveCount(0);
});

test("impor beberapa Markdown membuat tautan antar draf dan batch dapat diulang tanpa duplikasi", async ({ page }) => {
  await page.goto("/admin/import");
  await page.getByRole("tab", { name: "Markdown / Obsidian", exact: true }).click();
  const files = [
    { name: "pangkal.md", source: "# Pangkal Markdown\n\nLihat [rujukan](rujukan.txt)." },
    { name: "rujukan.txt", source: "# Rujukan Markdown\n\n###### Tingkat keenam\n\n- [x] Selesai" },
  ];
  const transfer = await page.evaluateHandle((sources) => {
    const data = new DataTransfer();
    for (const { name, source } of sources) data.items.add(new File([source], name));
    return data;
  }, files);
  await page.getByLabel("File Markdown atau teks").dispatchEvent("drop", { dataTransfer: transfer });
  await expect(page.getByRole("list", { name: "Antrean file" }).getByRole("listitem")).toHaveCount(2);
  await page.getByRole("button", { name: "Impor Semua (2 file)" }).click();
  const results = page.getByRole("region", { name: "Hasil impor Markdown" });
  await expect(results.getByRole("heading")).toHaveText("Draf dibuat (2)");
  const other = await results.getByRole("link", { name: "Rujukan Markdown" }).getAttribute("href");
  await results.getByRole("link", { name: "Pangkal Markdown" }).click();
  await expect(page.getByRole("textbox", { name: "Isi artikel" }).getByRole("link", { name: "rujukan" }))
    .toHaveAttribute("href", "/p/rujukan-markdown");
  await page.goto(other!);
  await expect(page.getByRole("textbox", { name: "Isi artikel" }).locator('h6[data-heading-level="6"]')).toHaveText("Tingkat keenam");

  const batch = { batchId: randomUUID(), files };
  const endpoint = "/api/admin/import/markdown";
  const first = await page.request.post(endpoint, { headers, data: batch });
  const retry = await page.request.post(endpoint, { headers, data: batch });
  expect(first.status()).toBe(201);
  expect(retry.status()).toBe(201);
  expect(await retry.json()).toEqual(await first.json());
});

test("Notion mengimpor Markdown dan HTML dari antrean serta melaporkan arsip yang gagal", async ({ page }) => {
  await page.goto("/admin/import");
  const picker = page.getByLabel("File ekspor Notion", { exact: true });
  const archive = await readFile("tests/fixtures/notion-export-sample.zip");
  await picker.setInputFiles([
    { name: "Ekspor A.zip", mimeType: "application/zip", buffer: archive },
    { name: "Ekspor B.zip", mimeType: "application/zip", buffer: archive },
    { name: "Catatan Notion.md", mimeType: "text/markdown", buffer: Buffer.from("Isi dari Markdown.") },
    { name: "Halaman HTML.html", mimeType: "text/html", buffer: Buffer.from("<p>Isi dari HTML.</p>") },
    { name: "dihapus.md", mimeType: "text/markdown", buffer: Buffer.from("Tidak diimpor.") },
    { name: "arsip-rusak.zip", mimeType: "application/zip", buffer: Buffer.from("Arsip tidak terbaca.") },
    { name: "format-lain.csv", mimeType: "text/csv", buffer: Buffer.from("Format tidak diimpor.") },
  ]);
  const queue = page.getByRole("list", { name: "Antrean file" });
  await expect(queue.getByRole("listitem")).toHaveCount(7);
  await queue.getByRole("button", { name: "Hapus dihapus.md dari antrean" }).click();
  await page.getByRole("button", { name: "Impor Semua (6 file)" }).click();
  await expect(page.getByRole("link", { name: "Catatan Notion", exact: true })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("link", { name: "Halaman HTML", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Artikel dibuat (6)", exact: true })).toBeVisible();
  await page.getByText("Unggahan gagal atau dilewati (1)", { exact: true }).click();
  await expect(page.getByText("format-lain.csv · Format file tidak didukung.")).toBeVisible();
  await page.getByText("File gagal atau dilewati (1)", { exact: true }).click();
  await expect(page.getByText(/arsip-rusak.zip · Arsip tidak dapat dibaca/)).toBeVisible();
});

test("Scheduler mengelola rule dan memasukkan draf ke slot WIB", async ({ page }) => {
  const title = "Draf slot " + randomUUID();
  const ruleName = "Slot uji browser " + randomUUID().slice(0, 8);
  const created = await page.request.post(path, { headers, data: { title, categoryId } });
  expect(created.status()).toBe(201);
  await page.goto("/admin");
  const nav = page.getByRole("navigation", { name: "Administrasi" });
  await expect(nav.getByRole("link", { name: "Scheduler" })).toBeVisible();
  await nav.getByRole("link", { name: "Scheduler" }).click();
  await expect(page.getByRole("columnheader", { name: "Nama Rule" })).toBeVisible();
  await page.getByRole("button", { name: "Tambah rule" }).click();
  const card = page.getByRole("dialog", { name: "Tambah rule" });
  await card.getByLabel("Nama rule").fill(ruleName);
  await chooseSingleSelect(card.getByRole("combobox", { name: "Frekuensi hari", exact: true }), "weekend");
  await expect(card.getByLabel("Sabtu")).toBeChecked();
  await expect(card.getByLabel("Senin")).not.toBeChecked();
  await chooseSingleSelect(card.getByRole("combobox", { name: "Frekuensi hari", exact: true }), "days");
  await card.getByLabel("Senin").check();
  await card.getByLabel("Jam (WIB)").fill("14");
  await card.getByLabel("Menit", { exact: true }).fill("30");
  await card.getByLabel("Aktif").check();
  await card.getByRole("button", { name: "Simpan rule" }).click();
  const saved = page.getByRole("row").filter({ has: page.getByRole("rowheader", { name: ruleName }) });
  await expect(saved).toContainText("14:30");
  await expect(saved.getByRole("button")).toHaveCount(3);
  await saved.getByRole("button", { name: /Edit rule/ }).click();
  const edit = page.getByRole("dialog", { name: "Edit Rule" });
  await expect(edit.getByRole("combobox", { name: "Frekuensi hari" })).toHaveText("Pilih Hari Tertentu");
  await expect(edit.getByRole("combobox", { name: "Menit", exact: true })).toHaveText("30");
  await edit.getByRole("button", { name: "Batal", exact: true }).click();
  await saved.getByRole("button", { name: /Jadwalkan artikel/ }).click();
  const assign = page.getByRole("dialog", { name: "Jadwalkan Artikel" });
  await chooseSingleSelect(assign.getByRole("combobox", { name: "Artikel", exact: true }), { label: title });
  await assign.getByRole("button", { name: "Jadwalkan artikel" }).click();
  const item = page.getByRole("row").filter({ hasText: title });
  await expect(item).toContainText("Menunggu");
  const bell = page.getByTestId("admin-notifications-button");
  await expect(bell).toHaveAccessibleName(/^Notifikasi \(\d+\)$/);
  await bell.click();
  const popover = page.getByRole("group", { name: /^Notifikasi/ });
  await expect(popover.getByRole("link", { name: new RegExp(title) })).toContainText(ruleName);
  await expect(popover.getByRole("button", { name: "Tandai semua dibaca" })).toBeEnabled();
  await expect(popover.getByRole("listitem").filter({ hasText: title })
    .getByRole("button", { name: "Tandai dibaca" })).toBeVisible();
  await popover.getByRole("link", { name: "Lihat semua" }).click();
  await expect(page).toHaveURL(/\/dashboard\/notifikasi$/);
  await expect(page.getByRole("heading", { name: "Notifikasi", exact: true })).toBeVisible();
  const tabs = page.getByRole("tablist", { name: "Kategori notifikasi" });
  await expect(tabs.getByRole("tab")).toHaveCount(5);
  await expect(tabs.getByRole("tab", { name: "Komentar", exact: true })).toBeVisible();
  await tabs.getByRole("tab", { name: /^Belum dibaca(?: \d+)?$/ }).click();
  const notice = page.getByRole("tabpanel").getByRole("listitem").filter({ hasText: title });
  await expect(notice).toContainText("Jadwal tayang");
  await notice.getByRole("button", { name: "Tandai dibaca" }).click();
  await expect(notice).toHaveCount(0);
  await bell.click();
  await expect(popover.getByRole("listitem").filter({ hasText: title })).toHaveAttribute("data-unread", "false");
  await page.goto("/admin/profile?status=scheduled");
  await expect(page.getByRole("link", { name: /^Terjadwal/ })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("link", { name: `Lihat ${title}`, exact: true })).toBeVisible();
  await page.goto("/admin/scheduler");
  await saved.getByRole("button", { name: /Hapus rule/ }).click();
  await page.getByRole("button", { name: "Ya, Hapus", exact: true }).click();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(saved).toBeVisible();
  await expect(item).toContainText("Menunggu");
  await saved.getByRole("button", { name: /Hapus rule/ }).click();
  await page.getByRole("button", { name: "Ya, Hapus", exact: true }).click();
  await expect(item).toContainText("Dibatalkan");
});

test("artikel dapat dijadwalkan dalam satu batch dengan waktu WIB berbeda dan diekspor", async ({ page }) => {
  const marker = "Export " + randomUUID().slice(0, 8);
  const names = [marker + " satu", marker + " dua"];
  const created = [];
  for (const title of names) {
    const response = await page.request.post(path, { headers, data: {
      title, categoryId, contentJson: { type: "doc", content: [{ type: "paragraph", content: [
        { type: "text", text: "Isi ekspor dengan aksen café." },
      ] }] },
    } });
    expect(response.status()).toBe(201);
    created.push(await response.json() as { permalink: string });
  }

  await page.goto("/admin/posts?" + new URLSearchParams({ q: marker }));
  await page.getByRole("button", { name: "Jadwalkan " + names[0], exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Jadwalkan Publikasi Artikel" });
  await expect(dialog.getByRole("group", { name: names[0], exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  for (const title of names) await page.getByRole("checkbox", { name: "Pilih " + title, exact: true }).check();
  await page.getByRole("button", { name: "Jadwalkan Terpilih", exact: true }).click();
  const first = dialog.getByRole("group", { name: names[0], exact: true });
  const second = dialog.getByRole("group", { name: names[1], exact: true });
  await first.getByLabel("Tanggal").fill("2099-01-01");
  await dialog.getByRole("button", { name: "Terapkan tanggal sama" }).click();
  await expect(second.getByLabel("Tanggal")).toHaveValue("2099-01-01");
  await first.getByLabel("Jam (WIB)").fill("09:00");
  await second.getByLabel("Jam (WIB)").fill("14:30");
  await dialog.getByRole("button", { name: "Simpan Jadwal" }).click();
  await expect(page.getByRole("cell", { name: "Terjadwal", exact: true })).toHaveCount(2);

  await page.goto("/admin/scheduler");
  await expect(page.getByRole("columnheader", { name: "Nama Rule" })).toHaveCSS("text-align", "center");
  await expect(page.getByRole("columnheader", { name: "Actions" })).toHaveCSS("text-align", "left");
  await expect(page.getByRole("columnheader", { name: "Catatan" })).toBeVisible();
  for (const [title, time] of [[names[0], "09.00"], [names[1], "14.30"]]) {
    const row = page.getByRole("row").filter({ hasText: title });
    await expect(row.getByRole("cell", { name: "Menunggu", exact: true })).toBeVisible();
    await expect(row.getByText(/Menunggu jadwal tayang/)).toContainText(time);
  }

  await page.goto("/admin/export");
  await page.getByRole("searchbox", { name: "Cari judul atau permalink" }).fill(marker);
  await chooseSingleSelect(page.getByRole("combobox", { name: "Status" }), "scheduled");
  await page.getByRole("button", { name: "Cari", exact: true }).click();
  await expect(page.getByRole("cell", { name: "Terjadwal", exact: true })).toHaveCount(2);
  await page.getByRole("checkbox", { name: "Pilih " + names[0], exact: true }).check();
  for (const [format, expected] of [["md", "title: " + names[0]], ["html", "<h1>" + names[0] + "</h1>"], ["pdf", "%PDF-"]]) {
    await page.locator(`input[name="format"][value="${format}"]`).check();
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export Terpilih (1)" }).click();
    const file = await download;
    expect(file.suggestedFilename()).toBe(created[0].permalink + "." + format);
    expect((await readFile((await file.path())!)).includes(expected)).toBe(true);
  }
  await page.locator('input[name="format"][value="md"]').check();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export Semua", exact: true }).click();
  const archive = await download;
  expect(archive.suggestedFilename()).toBe("artikel.md.zip");
  const zip = await readFile((await archive.path())!);
  expect(zip.subarray(0, 2).toString()).toBe("PK");
  for (const { permalink } of created) expect(zip.includes(permalink + ".md")).toBe(true);
});

test("Taksonomi menyediakan Filter, Sort, dan Tambah pada setiap tab", async ({ page }) => {
  const suffix = randomUUID().slice(0, 8);
  const name = "Galaksi " + suffix;
  const prefix = "galaksi-" + suffix;
  const db = getDb();
  const [category] = await db.insert(categories).values({ name, slug: prefix }).returning();
  const [tag] = await db.insert(tags).values({ name: name.toLowerCase(), slug: prefix }).returning();
  const [sequence] = await db.insert(series).values({ title: name, slug: prefix }).returning();
  const [related] = await db.insert(posts).values({
    title: "Artikel terkait " + suffix, permalink: "artikel-terkait-" + suffix, categoryId: category.id,
    authorId: userId, seriesId: sequence.id, contentJson: { type: "doc" }, contentHtml: "",
  }).returning();
  await db.insert(postTags).values({ postId: related.id, tagId: tag.id });
  try {
    await page.goto("/admin/taxonomy");
    for (const label of ["Kategori", "Tag", "Seri"]) {
      await page.getByRole("tab", { name: label, exact: true }).click();
      await chooseSingleSelect(page.getByRole("combobox", { name: "Urutkan", exact: true }), "name-desc");
      await expect(page).toHaveURL(/sort=name-desc/);
      await page.getByRole("button", { name: "Filter", exact: true }).click();
      await page.getByRole("searchbox", { name: "Cari " + label.toLowerCase() }).fill(prefix);
      await page.getByRole("button", { name: "Terapkan", exact: true }).click();
      const results = page.getByRole("table").locator("tbody tr");
      await expect(results).toHaveCount(1);
      await expect(results.first()).toContainText(prefix);
      const bulkActions = page.getByTestId("taxonomy-bulk-actions").getByRole("button");
      await expect(bulkActions).toHaveText(["Hapus terpilih", "Hapus semua"]);
      await expect(bulkActions.nth(0)).toBeDisabled();
      await expect(bulkActions.nth(1)).toBeEnabled();
      const relatedLink = results.first().getByRole("link", { name: /^Lihat artikel/ });
      await expect(results.first().getByRole("cell").nth(4)).toHaveText("1");
      await relatedLink.click();
      await expect(page.getByRole("link", { name: related.title, exact: true })).toBeVisible();
      await page.goBack();
      await expect(results).toHaveCount(1);
      await page.getByRole("columnheader").getByRole("checkbox", { name: "Select All" }).check();
      await expect(page.getByRole("button", { name: "Hapus terpilih (1)" })).toBeEnabled();
      await page.getByRole("button", { name: "Hapus terpilih (1)" }).click();
      await page.getByRole("dialog", { name: "Konfirmasi penghapusan" }).getByRole("button", { name: "Hapus", exact: true }).click();
      await expect(results).toHaveCount(0);
      await page.getByRole("button", { name: "Undo", exact: true }).click();
      await expect(results).toHaveCount(1);
      await page.getByRole("button", { name: "Tambah " + label.toLowerCase(), exact: true }).click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await page.keyboard.press("Escape");
    }
  } finally {
    await db.delete(posts).where(eq(posts.id, related.id));
    await db.delete(categories).where(eq(categories.id, category.id));
    await db.delete(tags).where(eq(tags.id, tag.id));
    await db.delete(series).where(eq(series.id, sequence.id));
  }
});

test("iklan dari Pustaka Media tampil per posisi dan menghitung penutupan per halaman", async ({ page }) => {
  const db = getDb();
  const suffix = randomUUID().slice(0, 8);
  const storagePath = "2026/12/" + randomUUID() + ".webp";
  const [asset] = await db.insert(media).values({ kind: "image", status: "ready", mimeType: "image/webp",
    originalName: "Banner uji " + suffix, storagePath, width: 800, height: 120, sizeBytes: 50n }).returning();
  const rightPath = "2026/12/" + randomUUID() + ".webp";
  const [rightAsset] = await db.insert(media).values({ kind: "image", status: "ready", mimeType: "image/webp",
    originalName: "Banner vertikal " + suffix, storagePath: rightPath, width: 300, height: 600, sizeBytes: 50n }).returning();
  const [article] = await db.insert(posts).values({
    title: "Artikel iklan " + suffix, permalink: "artikel-iklan-" + suffix, status: "published", publishedAt: new Date(),
    authorId: userId, categoryId, contentJson: { type: "doc" }, contentHtml: "<p>Awal.</p><p>Bagian kedua.</p><p>Terakhir.</p>",
  }).returning();
  let sponsorId: string | undefined;
  try {
    await page.goto("/admin/ads");
    await expect(page.getByRole("link", { name: "Iklan", exact: true })).toHaveAttribute("aria-current", "page");
    await page.getByRole("tab", { name: "Pengaturan slot" }).click();
    await page.getByLabel("Tampilkan semua iklan").check();
    await page.getByLabel("Jumlah klik × untuk menutup iklan").fill("2");
    await page.getByRole("button", { name: "Simpan pengaturan" }).click();
    await expect(page.getByText("Perubahan disimpan.", { exact: true })).toBeVisible();
    await page.getByRole("tab", { name: "Banner", exact: true }).click();
    const toolbar = page.getByTestId("ads-banner-toolbar");
    await expect(toolbar.getByRole("button")).toHaveText([
      "Matikan terpilih", "Matikan semua", "Hapus terpilih", "Hapus semua", "Tong Sampah (0)",
    ]);
    await expect(toolbar.getByTestId("ads-selection-status")).toHaveText("0 banner dipilih");
    await toolbar.getByRole("button", { name: "Tong Sampah (0)" }).click();
    await expect(page.getByText("Tong Sampah kosong.", { exact: true })).toBeVisible();
    await toolbar.getByRole("button", { name: "Kembali ke Banner" }).click();
    for (const [name, position] of [["Pengiklan tengah", "middle"], ["Pengiklan A", "right"], ["Pengiklan B", "right"]]) {
      await page.getByRole("button", { name: "Tambah banner" }).click();
      const form = page.getByRole("dialog", { name: "Tambah banner" });
      await form.getByLabel("Nama pengiklan").fill(name);
      await chooseSingleSelect(form.getByRole("combobox", { name: "Posisi", exact: true }), position);
      if (position === "right") await form.getByLabel("URL tujuan").fill("https://example.test/iklan");
      await chooseSingleSelect(form.getByRole("combobox", { name: "Gambar banner", exact: true }), position === "right" ? rightAsset.id : asset.id);
      await form.getByRole("button", { name: "Simpan banner" }).click();
      await expect(form).toBeHidden();
    }
    await page.route("**/uploads/" + storagePath, (route) => route.fulfill({ contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="120"><rect width="800" height="120" fill="#0284c7"/></svg>' }));
    await page.route("**/uploads/" + rightPath, (route) => route.fulfill({ contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="600"><rect width="300" height="600" fill="#0284c7"/></svg>' }));
    await page.goto("/p/" + article.permalink);
    const shell = page.locator(".public-shell");
    const reading = page.locator("[data-article-presentation]");
    const middle = page.locator('[data-ad-position="middle"]');
    await expect(middle).toBeVisible();
    expect(await middle.evaluate((element) => element.previousElementSibling?.textContent)).toBe("Bagian kedua.");
    const slot = page.locator('[data-ad-position="right"]');
    await expect(slot).toHaveCSS("position", "sticky");
    await expect(slot).toHaveCSS("top", "84px");
    await expect(slot).toHaveCSS("border-top-width", "0px");
    await expect.poll(async () => (await slot.boundingBox())?.width ?? 0).toBeGreaterThanOrEqual(300);
    const shellWidth = (await shell.boundingBox())!.width;
    const articleWidth = (await reading.boundingBox())!.width;
    await expect(slot.locator(".ad-close-controls")).toHaveCSS("opacity", "0");
    const imageLink = slot.getByRole("link", { name: "Pengiklan A", exact: true });
    await expect(imageLink).toHaveAttribute("target", "_blank");
    await expect(imageLink).toHaveAttribute("rel", /noopener noreferrer/);
    const image = await imageLink.boundingBox();
    await page.mouse.move(image!.x + image!.width * .72, image!.y + 100);
    await expect(slot.locator(".ad-close-controls")).toHaveCSS("opacity", "1");
    await page.mouse.down();
    await page.mouse.move(image!.x + image!.width * .25, image!.y + 102, { steps: 6 });
    await page.mouse.up();
    await expect(slot.getByRole("img", { name: "Pengiklan B" })).toBeVisible();
    expect(page.context().pages()).toHaveLength(1);
    const close = slot.getByRole("button", { name: "Tutup iklan", exact: true });
    await expect(close).not.toHaveAttribute("title", /.+/);
    await close.click();
    await expect(close).toHaveAccessibleName("Tutup iklan");
    await close.click();
    await expect(close).toHaveAccessibleName("Tutup iklan");
    await page.waitForTimeout(1050);
    await close.click();
    await expect(slot.getByRole("img", { name: "Pengiklan A" })).toBeVisible();
    await expect(slot.getByRole("button", { name: "Iklan berikutnya" })).toBeHidden();
    await page.waitForTimeout(1050);
    await close.click();
    await page.waitForTimeout(1050);
    await close.click();
    await expect(slot).toBeHidden();
    await expect.poll(async () => (await reading.boundingBox())!.width).toBeGreaterThan(articleWidth);
    expect((await shell.boundingBox())!.width).toBe(shellWidth);
    await page.reload();
    await slot.hover();
    await expect(slot.getByRole("button", { name: "Iklan berikutnya" })).toBeVisible();
    await page.setViewportSize({ width: 820, height: 1000 });
    await expect(page.locator("[data-ad-position]")).toHaveCount(0);
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.locator("[data-ad-position]")).toHaveCount(0);
    await page.setViewportSize({ width: 1280, height: 720 });

    const sponsor = { name: "Sponsor kategori", url: "https://example.test/sponsor", position: "top",
      enabled: true, mediaId: asset.id, duration: { days: 1, hours: 0, minutes: 0 },
      target: "category", categoryIds: [categoryId], devices: { desktop: true, tablet: false, mobile: false },
      priority: 1, sponsor: true, startAt: new Date(Date.now() + 3600_000).toISOString(),
      endAt: new Date(Date.now() + 7200_000).toISOString() };
    const addSponsor = await page.request.patch("/api/admin/ads", { headers, data: { action: "save", banner: sponsor } });
    expect(addSponsor.ok()).toBe(true);
    const config = await addSponsor.json() as { banners: { id: string; name: string }[] };
    sponsorId = config.banners.find(({ name }) => name === sponsor.name)!.id;

    await page.goto("/admin/ads");
    const sponsorRow = page.getByRole("row").filter({ hasText: sponsor.name });
    await expect(sponsorRow.getByRole("cell", { name: "Terjadwal", exact: true })).toBeVisible();
    const activate = await page.request.patch("/api/admin/ads", { headers, data: {
      action: "save", id: sponsorId, banner: { ...sponsor, startAt: new Date(Date.now() - 30_000).toISOString() },
    } });
    expect(activate.ok()).toBe(true);
    const audience = { page: "article", category: categoryId, device: "desktop" };
    for (const params of [{ ...audience, device: "mobile" }, { ...audience, category: randomUUID() }, { ...audience, page: "archive" }]) {
      const delivery = await page.request.get("/api/public/ads?" + new URLSearchParams(params));
      expect((await delivery.json()).banners.map(({ id }: { id: string }) => id)).not.toContain(sponsorId);
    }
    await page.goto("/p/" + article.permalink);
    const sponsorSlot = page.locator('[data-ad-position="top"]');
    await sponsorSlot.scrollIntoViewIfNeeded();
    await expect(sponsorSlot.getByText("Sponsor", { exact: true })).toBeVisible();
    await expect(sponsorSlot.getByRole("link", { name: sponsor.name })).toHaveAttribute("rel", "sponsored noopener noreferrer");
    await expect.poll(async () => (await db.select().from(adBannerStats).where(eq(adBannerStats.bannerId, sponsorId!)))[0]?.views).toBe(1);
    const click = await page.request.post("/api/public/ads", { headers, data: { ...audience, id: sponsorId, event: "click" } });
    expect(click.status()).toBe(204);
    await page.goto("/admin/ads");
    await expect(sponsorRow.getByRole("cell", { name: "100%", exact: true })).toBeVisible();
    await sponsorRow.getByRole("button", { name: "Reset statistik " + sponsor.name }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Hapus", exact: true }).click();
    await expect(sponsorRow.getByRole("cell", { name: "0%", exact: true })).toBeVisible();
    const actions = sponsorRow.getByRole("group", { name: "Aksi banner" });
    await expect(actions.getByRole("button")).toHaveCount(3);
    const statusSwitch = actions.getByRole("switch");
    await expect(statusSwitch).toBeChecked();
    await statusSwitch.click();
    await expect(statusSwitch).not.toBeChecked();
    await expect(sponsorRow.getByRole("cell", { name: "Nonaktif", exact: true })).toBeVisible();
    await expect(statusSwitch).toBeEnabled();
    await page.reload();
    await expect(statusSwitch).not.toBeChecked();
    await statusSwitch.click();
    await expect(statusSwitch).toBeChecked();
    await expect(sponsorRow.getByText("Aktif", { exact: true })).toBeVisible();
    await expect(statusSwitch).toBeEnabled();
  } finally {
    if (sponsorId) await db.delete(adBannerStats).where(eq(adBannerStats.bannerId, sponsorId));
    await db.delete(siteSettings).where(eq(siteSettings.key, "article.ads"));
    await db.delete(posts).where(eq(posts.id, article.id));
    await db.delete(media).where(eq(media.id, asset.id));
    await db.delete(media).where(eq(media.id, rightAsset.id));
  }
});

test("preset Taksonomi mempertahankan data dan menolak nama duplikat", async ({ page }) => {
  await page.goto("/admin/taxonomy?q=IT+Service+Management");
  await expect(page.getByRole("button", { name: "Muat preset IT" })).toHaveCount(0);
  await expect(page.getByRole("table").getByText("IT Service Management", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Tambah kategori" }).click();
  const form = page.getByRole("dialog");
  await form.getByLabel("Nama", { exact: true }).fill("  linux SERVER  ");
  await form.getByLabel("Slug", { exact: false }).fill("alternatif-linux");
  await form.getByRole("button", { name: "Simpan" }).click();
  await expect(form.getByRole("alert")).toContainText("Duplikat tidak diperbolehkan");
});

test("indikator sidebar bertahan saat berpindah halaman dan mengikuti grup aktif", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/admin");
  const nav = page.getByRole("navigation", { name: "Administrasi" });
  const pill = nav.getByTestId("admin-sidebar-active-indicator");
  await expect(pill).toHaveCSS("opacity", "1");
  const originalPill = await pill.elementHandle();
  for (const [label, href] of [["Taksonomi", "/admin/taxonomy"], ["Iklan", "/admin/ads"], ["Artikel", "/admin/posts"]]) {
    const link = nav.getByRole("link", { name: label, exact: true });
    await link.click();
    await expect(page).toHaveURL(href);
    await expect(link).toHaveAttribute("aria-current", "page");
    await expect.poll(async () => Math.abs((await pill.boundingBox())!.y - (await link.boundingBox())!.y)).toBeLessThan(1);
    expect(await pill.evaluate((element, original) => element === original, originalPill)).toBe(true);
  }

  await nav.getByTestId("admin-content-toggle").click();
  await expect(pill).toHaveCSS("opacity", "0");
  await nav.getByTestId("admin-content-toggle").click();
  await expect(pill).toHaveCSS("opacity", "1");
  await page.getByTestId("admin-sidebar-collapse-button").click();
  const keyboard = await page.getByTestId("admin-sidebar-shortcuts-button").boundingBox();
  const logout = await page.getByRole("button", { name: "Keluar", exact: true }).boundingBox();
  expect(keyboard!.y).toBeLessThan(logout!.y);
});

test("panduan pintasan menghormati input dan bisa dibuka dari drawer", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/admin");
  const keyboard = page.getByTestId("admin-sidebar-shortcuts-button");
  const panel = page.getByTestId("admin-keyboard-shortcuts-dialog");

  await keyboard.click();
  await expect(panel).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(keyboard).toBeFocused();

  await page.keyboard.press("?");
  await expect(panel).toBeVisible();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Control+k");
  const search = page.getByTestId("admin-command-palette-input");
  await expect(search).toBeFocused();
  await search.press("?");
  await expect(search).toHaveValue("?");
  await expect(panel).toBeHidden();
  await search.fill("Taksonomi");
  await search.press("ArrowDown");
  await search.press("Enter");
  await expect(page).toHaveURL("/admin/taxonomy");

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByTestId("admin-sidebar-open-button").click();
  await page.getByTestId("admin-drawer-shortcuts-button").click();
  await expect(panel).toBeVisible();
  await expect(page.getByRole("dialog", { name: "Blog Dashboard" })).toBeHidden();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("admin-sidebar-open-button")).toBeFocused();
});
