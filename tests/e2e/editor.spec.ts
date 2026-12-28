import { chooseSingleSelect, openSingleSelect } from "../support/single-select";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { eq } from "drizzle-orm";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import PDFDocument from "pdfkit";
import sharp from "sharp";
import { closePool, getDb } from "../../src/db/client";
import { categories, media, permissions, posts, sessions, userPermissions, users } from "../../src/db/schema";
import { permissionCatalog } from "../../src/lib/permissions";
import { digest, newToken } from "../../src/server/auth/crypto";

const origin = "http://127.0.0.1:3100";
const prefix = "/api/admin/posts";
const originHeader = { Origin: origin };
const imageUploadName = /^image_\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}(?:_\d+)?\.png$/;

let user: string;
let category: string;
let mediaId: string;
const enabled = !!process.env.TEST_DATABASE_URL;
test.skip(!enabled, "Memerlukan database development sementara dengan migrasi terbaru");

async function signIn(context: BrowserContext) {
  const token = newToken();
  await getDb().insert(sessions).values({ id: digest(token), userId: user, expiresAt: new Date(Date.now() + 3600_000) });
  await context.addCookies([{ name: "__Host-riko-session", value: token, domain: "127.0.0.1", path: "/", secure: true, httpOnly: true, sameSite: "Lax" }]);
}

async function create(page: Page, title: string) {
  const response = await page.request.post(prefix, { headers: originHeader, data: { title, categoryId: category } });
  expect(response.status()).toBe(201);
  return response.json();
}

test.beforeAll(async () => {
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
  const db = getDb();
  await db.insert(permissions).values(permissionCatalog.map(([code, description]) => ({ code, description }))).onConflictDoNothing();
  const [account] = await db.insert(users).values({ name: "Penulis Browser", email: randomUUID() + "@example.com" }).returning();
  user = account.id;
  await db.insert(userPermissions).values(
    ["post:create", "post:read", "post:update:own", "post:update:any", "post:publish", "post:delete", "media:upload", "media:delete"].map((permission) => ({ userId: user, permission })),
  );
  const [tax] = await db.insert(categories).values({ name: "Kategori E2E", slug: "e2e-" + randomUUID() }).returning();
  category = tax.id;
  const id = randomUUID();
  const [asset] = await db.insert(media).values({
    id, kind: "image", status: "ready", storagePath: "2026/12/" + id + ".webp",
    mimeType: "image/webp", originalName: "Gambar E2E", sizeBytes: 12n, uploaderId: user, width: 16, height: 16,
  }).returning();
  mediaId = asset.id;
});

test.afterAll(async () => {
  if (!enabled) return;
  const db = getDb();
  try {
    if (user) await db.delete(posts).where(eq(posts.authorId, user));
    if (mediaId) await db.delete(media).where(eq(media.id, mediaId));
    if (category) await db.delete(categories).where(eq(categories.id, category));
    if (user) await db.delete(users).where(eq(users.id, user));
  } finally { await closePool(); }
});

test.beforeEach(async ({ context }) => signIn(context));

test("AC-E1 autosave setelah jeda dan alur menulis hingga terbit", async ({ page }) => {
  await page.goto("/admin");
  await page.getByRole("link", { name: "Tulis artikel" }).click();
  await expect(page.getByRole("heading", { name: "Tulis artikel" })).toBeVisible();
  const title = page.getByLabel("Judul artikel");
  await expect(title).toBeEditable();
  await title.fill("Catatan Editor E2E");
  await page.getByRole("textbox", { name: "Isi artikel" }).fill("Teks pertama dari editor.");
  await chooseSingleSelect(page.getByRole("combobox", { name: "Kategori", exact: true }), category);
  await expect(page).toHaveURL(/\/admin\/posts\/[\w-]{36}$/, { timeout: 12_000 });
  const id = new URL(page.url()).pathname.split("/").at(-1);
  const before = await (await page.request.get(prefix + "/" + id)).json();
  await page.getByRole("textbox", { name: "Isi artikel" }).fill("Teks kedua untuk publikasi.");
  await expect.poll(async () => (await (await page.request.get(prefix + "/" + id)).json()).version,
    { timeout: 12_000 }).toBeGreaterThan(before.version);
  await page.getByRole("button", { name: "Terbitkan", exact: true }).click();
  await expect(page.getByText("Artikel terbit", { exact: true })).toBeVisible();
  const after = await (await page.request.get(prefix + "/" + id)).json();
  expect(after).toMatchObject({ status: "published", title: "Catatan Editor E2E" });
  expect(after.contentHtml).toContain("Teks kedua untuk publikasi.");
  expect(Date.parse(after.updatedAt)).toBeGreaterThan(Date.parse(before.updatedAt));
});

test("AC-E2 konflik dua sesi dapat ditimpa atau dimuat ulang", async ({ browser, page }) => {
  const created = await create(page, "Draf konflik");
  const url = "/admin/posts/" + created.id;
  const otherContext = await browser.newContext();
  try {
    await signIn(otherContext);
    const second = await otherContext.newPage();
    await Promise.all([page.goto(url), second.goto(origin + url)]);
    await expect(page.getByLabel("Judul artikel")).toBeEditable();
    await expect(second.getByLabel("Judul artikel")).toBeEditable();

    await page.getByLabel("Judul artikel").fill("Versi pertama");
    await page.getByRole("button", { name: "Simpan draf" }).click();
    await expect.poll(async () => (await (await page.request.get(prefix + "/" + created.id)).json()).version).toBe(2);

    await second.getByLabel("Judul artikel").fill("Versi kedua");
    await second.getByRole("button", { name: "Simpan draf" }).click();
    await expect(second.getByRole("dialog", { name: "Konflik penyimpanan" })).toBeVisible();
    await second.getByRole("button", { name: "Timpa", exact: true }).click();
    await expect.poll(async () => (await (await page.request.get(prefix + "/" + created.id)).json()).title).toBe("Versi kedua");

    await page.getByLabel("Judul artikel").fill("Draf lokal lain");
    await page.getByRole("button", { name: "Simpan draf" }).click();
    await expect(page.getByRole("dialog", { name: "Konflik penyimpanan" })).toBeVisible();
    await page.getByRole("button", { name: "Muat versi terbaru" }).click();
    await expect(page.getByLabel("Judul artikel")).toHaveValue("Versi kedua");
  } finally { await otherContext.close(); }
});

test("AC-E3 menolak gambar tanpa alt text dan lebih dari satu jump break", async ({ page }) => {
  const created = await create(page, "Draf validasi");
  const url = "/admin/posts/" + created.id;
  const api = prefix + "/" + created.id;
  const image = { type: "resizableImage", attrs: { mediaId, alt: "" } };
  const contentJson = { type: "doc", content: [image] };
  const patch = await page.request.patch(api, { headers: originHeader, data: { version: 1, contentJson } });
  expect(patch.status()).toBe(200);
  await page.goto(url);
  await page.getByRole("button", { name: "Terbitkan", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Isi alt text" })).toBeVisible();
  const alt = await page.request.post(api + "/publish", { headers: originHeader, data: { version: 2 } });
  expect(alt.status()).toBe(422);
  expect(await alt.json()).toEqual({ error: "ALT_REQUIRED" });

  const patched = await page.request.patch(api, { headers: originHeader, data: {
    version: 2, contentJson: { type: "doc", content: [{ type: "jumpBreak" }, { type: "jumpBreak" }] },
  } });
  expect(patched.status()).toBe(200);
  await page.reload();
  await page.getByRole("button", { name: "Terbitkan", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "maksimal satu jump break" })).toBeVisible();
  const breaks = await page.request.post(api + "/publish", { headers: originHeader, data: { version: 3 } });
  expect(breaks.status()).toBe(422);
  expect(await breaks.json()).toEqual({ error: "TOO_MANY_JUMP_BREAKS" });
});

test("draf offline disimpan ke IndexedDB dan dikirim saat online", async ({ context, page }) => {
  const created = await create(page, "Draf offline");
  await page.goto("/admin/posts/" + created.id);
  await expect(page.getByLabel("Judul artikel")).toBeEditable();
  await context.setOffline(true);
  try {
    await page.getByRole("textbox", { name: "Isi artikel" }).fill("Disimpan tanpa jaringan.");
    await expect(page.getByRole("status")).toContainText("Offline");
    await expect.poll(() => page.evaluate(() => new Promise<boolean>((resolve) => {
      const db = indexedDB.open("blog-riko-drafts");
      db.onsuccess = () => {
        const request = db.result.transaction("drafts").objectStore("drafts").getAll();
        request.onsuccess = () => { resolve(JSON.stringify(request.result).includes("Disimpan tanpa jaringan.")); db.result.close(); };
        request.onerror = () => resolve(false);
      };
      db.onerror = () => resolve(false);
    }))).toBe(true);
  } finally { await context.setOffline(false); }
  await expect.poll(async () => (await (await page.request.get(prefix + "/" + created.id)).json()).contentHtml,
    { timeout: 12_000 }).toContain("Disimpan tanpa jaringan.");
});

test("shortcut Markdown, slash command, Bubble Menu, dan pemilih media", async ({ page }) => {
  const created = await create(page, "Draf perintah");
  await page.goto("/admin/posts/" + created.id);
  const editor = page.getByRole("textbox", { name: "Isi artikel" });
  await expect(editor).toBeEditable();
  await editor.click();
  await page.keyboard.type("# ");
  await page.keyboard.type("Heading");
  await expect(editor.locator("h2")).toHaveText("Heading");
  await page.keyboard.press("Shift+Home");
  await expect(page.locator("[data-bubble-menu]").getByRole("button", { name: "Tebal" })).toBeVisible();
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await page.keyboard.type("/kut");
  await page.getByRole("listbox", { name: "Perintah editor" }).getByRole("option", { name: "Kutipan" }).click();
  await expect(editor.locator("blockquote")).toBeVisible();

  await page.getByRole("group", { name: "Toolbar editor", exact: true }).getByRole("button", { name: "Gambar", exact: true }).click();
  await page.getByRole("button", { name: "Pilih gambar dari pustaka" }).click();
  await page.getByRole("button", { name: "Gambar E2E" }).click();
  const image = editor.locator("[data-image-node]");
  const menu = page.getByRole("menu", { name: "Menu konteks gambar" });
  await expect(page.getByLabel("Alt text gambar")).toHaveCount(0);
  await image.locator("img").click({ button: "right" });
  await menu.getByRole("menuitem", { name: "Alt text" }).click();
  const alt = page.getByRole("dialog", { name: "Alt text" });
  await alt.getByLabel("Alt text gambar").fill("Sampel gambar editor");
  await alt.getByLabel("Gambar dekoratif").check();
  await alt.getByLabel("Gambar dekoratif").uncheck();
  await alt.getByRole("button", { name: "Simpan" }).click();
  await image.click({ button: "right" });
  await menu.getByRole("menuitem", { name: "Caption" }).click();
  const caption = page.getByRole("dialog", { name: "Caption" });
  await caption.getByLabel("Caption").fill("Contoh caption");
  await caption.getByRole("button", { name: "Simpan" }).click();
  await expect(editor.getByText("Contoh caption")).toBeVisible();

  async function dragResize(side: "kiri" | "kanan", distance: number) {
    await image.hover();
    const handle = image.getByRole("button", { name: "Ubah ukuran gambar dari " + side });
    await handle.scrollIntoViewIfNeeded();
    await handle.hover();
    const bounds = (await handle.boundingBox())!;
    const x = bounds.x + bounds.width / 2;
    const y = bounds.y + bounds.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + distance, y, { steps: 4 });
    await page.mouse.up();
  }
  const originalWidth = (await image.boundingBox())!.width;
  await dragResize("kanan", -50);
  await expect.poll(async () => (await image.boundingBox())!.width).toBeLessThan(originalWidth);
  const smallerWidth = (await image.boundingBox())!.width;
  await dragResize("kiri", -20);
  await expect.poll(async () => (await image.boundingBox())!.width).toBeGreaterThan(smallerWidth);

  await image.click({ button: "right" });
  await menu.getByRole("menuitem", { name: "Perataan" }).hover();
  await page.getByRole("menu", { name: "Perataan" }).getByRole("menuitemcheckbox", { name: "Kanan" }).click();
  await page.getByRole("button", { name: "Simpan draf" }).click();
  await expect.poll(async () => (await (await page.request.get(prefix + "/" + created.id)).json()).contentHtml)
    .toMatch(/data-align="right".*alt="Sampel gambar editor".*<figcaption>Contoh caption<\/figcaption>/);
  await image.click({ button: "right" });
  await menu.getByRole("menuitem", { name: "Lepas gambar" }).click();
  await expect(image).toHaveCount(0);
});

test("menu konteks editor mempertahankan seleksi dan menyimpan hasil format", async ({ page }) => {
  const created = await create(page, "Draf menu konteks");
  await page.goto("/admin/posts/" + created.id);
  const editor = page.getByRole("textbox", { name: "Isi artikel" });
  await expect(editor).toBeEditable();
  const menu = page.getByRole("menu", { name: "Menu konteks editor" });
  const format = page.getByRole("menu", { name: "Format", exact: true });
  await editor.click({ button: "right" });
  await expect(menu.getByRole("menuitem", { name: "Cut", exact: true })).toBeDisabled();
  await expect(menu.getByRole("menuitem", { name: "Copy", exact: true })).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();

  await editor.fill("Teks terpilih");
  await editor.press("End");
  await editor.press("Shift+Home");
  await editor.press("Shift+F10");
  await expect(menu.getByRole("menuitem", { name: "Copy", exact: true })).toBeEnabled();
  await menu.getByRole("menuitem", { name: "Format" }).hover();
  await format.getByRole("menuitem", { name: "Highlight" }).hover();
  await page.getByRole("menu", { name: "Highlight", exact: true }).getByRole("menuitem", { name: "Purple" }).click();
  await expect(editor.locator("mark[data-token=mark-purple]")).toHaveText("Teks terpilih");
  await expect(page.getByRole("button", { name: "Warna Sorotan" })).toHaveAttribute("data-active", "true");

  await editor.press("End");
  await editor.press("Shift+F10");
  await menu.getByRole("menuitem", { name: "Insert" }).click();
  await page.getByRole("menu", { name: "Insert", exact: true }).getByRole("menuitem", { name: "Footnote" }).click();
  await page.getByLabel("Isi catatan kaki").fill("Sumber E2E");
  await page.getByRole("button", { name: "Sisipkan", exact: true }).click();
  await expect(editor.locator("[data-footnote]")).toHaveText("Sumber E2E");

  await page.getByRole("button", { name: "Simpan draf" }).click();
  await expect.poll(async () => (await (await page.request.get(prefix + "/" + created.id)).json()).contentHtml)
    .toContain('id="footnote:1">Sumber E2E');
  await page.reload();
  await expect(editor.locator("mark[data-token=mark-purple]")).toHaveText("Teks terpilih");
  await expect(editor.locator("[data-footnote]")).toHaveText("Sumber E2E");
});

test("paste lewat menu keyboard mempertahankan format dan mendukung teks biasa", async ({ context, page }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const created = await create(page, "Draf clipboard");
  await page.goto("/admin/posts/" + created.id);
  const editor = page.getByRole("textbox", { name: "Isi artikel" });
  const menu = page.getByRole("menu", { name: "Menu konteks editor" });
  async function choose(label: string) {
    await editor.press("Shift+F10");
    await menu.getByRole("menuitem", { name: label, exact: true }).click();
  }

  await editor.fill("Teks tebal");
  await editor.press("End");
  await editor.press("Shift+Home");
  await editor.press("ControlOrMeta+b");
  await expect(editor.locator("strong")).toHaveText("Teks tebal");
  await choose("Cut");
  await expect(editor).not.toContainText("Teks tebal");
  await choose("Paste");
  await expect(editor.locator("strong")).toHaveText("Teks tebal");

  await editor.fill("");
  await page.evaluate(() => navigator.clipboard.writeText("**Markdown literal**"));
  await choose("Paste as plain text");
  await expect(editor).toContainText("**Markdown literal**");
  await expect(editor.locator("strong")).toHaveCount(0);
});

test("toolbar ikon mengikuti seleksi dan menyediakan pratinjau Heading 1–9", async ({ page }) => {
  const created = await create(page, "Draf toolbar");
  await page.goto("/admin/posts/" + created.id);
  const editor = page.getByRole("textbox", { name: "Isi artikel" });
  const toolbar = page.getByRole("group", { name: "Toolbar editor", exact: true });
  const bold = toolbar.getByRole("button", { name: "Bold" });
  const heading = toolbar.getByRole("combobox", { name: "Blok teks" });
  await editor.fill("Judul bagian");
  await editor.press("End");
  await editor.press("Shift+Home");
  await bold.hover();
  await expect(page.getByRole("tooltip", { name: "Bold" })).toBeVisible();
  await bold.click();
  await expect(bold).toHaveAttribute("aria-pressed", "true");
  await expect(editor.locator("strong")).toHaveText("Judul bagian");
  await heading.click();
  const levels = page.getByRole("listbox", { name: "Blok teks" });
  await expect(levels.getByRole("option")).toHaveCount(21);
  const first = levels.getByRole("option", { name: "Heading 1", exact: true }).getByText("Heading 1", { exact: true });
  const sixth = levels.getByRole("option", { name: "Heading 6", exact: true });
  await expect(first).toHaveCSS("font-size", "28px");
  await sixth.click();
  await expect(editor.locator('h6[data-heading-level="6"]')).toHaveText("Judul bagian");
  await expect(editor.locator("h6")).toHaveCSS("font-size", "15px");
  await toolbar.getByRole("combobox", { name: "Rata Kiri", exact: true }).click();
  await page.getByRole("listbox", { name: "Rata Kiri", exact: true }).getByRole("option", { name: "Rata Tengah" }).click();
  await expect(editor.locator("h6")).toHaveCSS("text-align", "center");
  await expect(toolbar.getByRole("combobox", { name: "Rata Tengah", exact: true })).toHaveAttribute("data-active", "true");
});

test("sumber Markdown dan HTML tersinkron sambil mempertahankan format khusus", async ({ page }) => {
  const created = await create(page, "Draf mode sumber");
  await page.goto("/admin/posts/" + created.id);
  const visual = page.getByRole("textbox", { name: "Isi artikel" });
  await expect(visual).toBeEditable();
  await visual.fill("Teks berbingkai");
  await visual.press("End");
  await visual.press("Shift+Home");
  await page.getByRole("button", { name: "Character Border", exact: true }).click();
  await expect(visual.locator("[data-character-border]")).toHaveText("Teks berbingkai");

  await page.getByRole("button", { name: "Markdown View", exact: true }).click();
  const markdown = page.getByRole("textbox", { name: "Markdown View" });
  const value = await markdown.inputValue();
  expect(value).toContain("data-character-border");
  await markdown.fill(value + "\n\n## Sumber Markdown\n\n- [x] Tugas\n\n**Satu** kalimat.");
  await page.getByRole("button", { name: "HTML View", exact: true }).click();
  const html = page.getByRole("textbox", { name: "HTML View" });
  const markup = await html.inputValue();
  expect(markup).toContain("<h3>Sumber Markdown</h3>");
  expect(markup).toContain('data-type="taskList"');
  await html.fill(markup + '\n<p dir="rtl" style="line-height:3">HTML kemudian.</p>');
  await page.getByRole("button", { name: "Compose View", exact: true }).click();
  await expect(visual.locator("[data-character-border]")).toHaveText("Teks berbingkai");
  await expect(visual.locator("h3")).toHaveText("Sumber Markdown");
  await expect(visual.locator('p[dir="rtl"]')).toHaveText("HTML kemudian.");
});

test("warna kustom, arah teks, shortcut indentasi, dan simbol bullet mengikuti editor", async ({ page }) => {
  const created = await create(page, "Draf format lanjutan");
  await page.goto("/admin/posts/" + created.id);
  const visual = page.getByRole("textbox", { name: "Isi artikel" });
  await visual.fill("Teks");
  await visual.press("End");
  await visual.press("Shift+Home");
  await page.getByRole("button", { name: "Warna Teks", exact: true }).click();
  const color = page.getByRole("dialog", { name: "Warna Teks", exact: true });
  await expect(color.getByRole("group", { name: "20 warna preset" }).getByRole("button")).toHaveCount(20);
  await color.getByLabel("HEX", { exact: true }).fill("#123456");
  await expect(color.getByLabel("R", { exact: true })).toHaveValue("18");
  await color.getByRole("button", { name: "Terapkan", exact: true }).click();
  await expect(visual.locator("span[data-color]")).toHaveAttribute("data-color", "#123456");
  await page.getByRole("button", { name: "Right-to-Left Text Direction", exact: true }).click();
  await expect(visual.locator("p")).toHaveAttribute("dir", "rtl");
  await visual.press("Control+m");
  await expect(visual.locator("p")).toHaveAttribute("data-indent", "1");
  await visual.press("Control+Shift+m");
  await expect(visual.locator("p")).not.toHaveAttribute("data-indent", "1");
  await page.getByRole("button", { name: "Bullet Library", exact: true }).click();
  await page.getByRole("button", { name: "Wajik", exact: true }).click();
  await expect(visual.locator("ul")).toHaveAttribute("data-bullet", "◆");
  await visual.press("Control+Shift+l");
  await expect(visual.locator("ul")).toHaveCount(0);
});

test("gambar dari file dan drop diproses worker dan tampil di editor serta Pustaka Media", async ({ page }) => {
  const created = await create(page, "Draf unggah gambar");
  await page.goto("/admin/posts/" + created.id);
  const editor = page.getByRole("textbox", { name: "Isi artikel" });
  await expect(editor).toBeEditable();
  const png = await sharp({ create: { width: 38, height: 26, channels: 3, background: "navy" } }).png().toBuffer();
  const file = (name: string) => ({ name, mimeType: "image/png", buffer: png });
  await page.getByRole("button", { name: "Gambar", exact: true }).click();
  await page.getByLabel("File dari perangkat").setInputFiles(file("editor-picker.png"));
  await expect(editor.locator("img")).toHaveCount(1, { timeout: 15_000 });
  await expect.poll(() => editor.locator("img").evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(38);

  const data = await page.evaluateHandle((bytes) => {
    const transfer = new DataTransfer();
    transfer.items.add(new File([new Uint8Array(bytes)], "editor-drop.png", { type: "image/png" }));
    return transfer;
  }, Array.from(png));
  const rect = (await editor.boundingBox())!;
  await editor.dispatchEvent("drop", { dataTransfer: data, clientX: rect.x + 15, clientY: rect.y + rect.height - 15 });
  await expect(editor.locator("img")).toHaveCount(2, { timeout: 15_000 });

  await page.goto("/admin/media");
  await page.getByRole("button", { name: "Unggah Media", exact: true }).click();
  const queued = page.waitForResponse((response) => response.url().endsWith("/api/admin/media") && response.request().method() === "POST");
  await page.getByRole("dialog", { name: "Unggah Media" }).getByLabel("File media").setInputFiles(file("library-picker.png"));
  const { originalName } = await (await queued).json();
  expect(originalName).toMatch(imageUploadName);
  const library = page.getByRole("button", { name: new RegExp("^" + originalName.replace(".", "\\.")) });
  await expect(library.locator("img")).toBeVisible({ timeout: 15_000 });
  await expect.poll(() => library.locator("img").evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(38);
});

test("permalink live membuka preview dan artikel .html serta terbit tanpa memilih kategori", async ({ context, page }) => {
  await page.goto("/admin/posts/new");
  const title = page.getByLabel("Judul artikel");
  const editor = page.getByRole("textbox", { name: "Isi artikel" });
  await expect(title).toBeEditable();
  await title.fill("Contoh Blogger");
  await editor.fill("Isi pratinjau sebelum publikasi.");
  const link = page.getByRole("link", { name: /\/contoh-blogger\.html$/ });
  await expect(page.getByRole("radio", { name: "Automatic Permalink" })).toBeChecked();
  await expect(link).toHaveAttribute("target", "_blank");
  const [preview] = await Promise.all([context.waitForEvent("page"), link.click()]);
  await expect(preview.getByRole("heading", { name: "Contoh Blogger" })).toBeVisible();
  await expect(preview.getByText("Isi pratinjau sebelum publikasi.")).toBeVisible();
  await preview.close();
  await page.getByRole("radio", { name: "Custom Permalink" }).check();
  await page.getByLabel("Slug kustom").fill("tautan-blogger");
  await title.fill("Judul yang diubah");
  const custom = page.getByRole("link", { name: /\/tautan-blogger\.html$/ });
  await expect(custom).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Kategori", exact: true })).toHaveText("Pilih kategori");
  const publish = page.getByRole("button", { name: "Terbitkan", exact: true });
  await publish.hover();
  await expect(page.getByRole("tooltip", { name: "Terbitkan" })).toBeVisible();
  await publish.click();
  await expect(page.getByText("Artikel terbit", { exact: true })).toBeVisible();
  const [published] = await Promise.all([context.waitForEvent("page"), custom.click()]);
  await expect(published).toHaveURL(/\/tautan-blogger\.html$/);
  await expect(published.getByRole("heading", { name: "Judul yang diubah", exact: true })).toBeVisible();
  await expect(published.getByRole("link", { name: "Uncategorized", exact: true })).toBeVisible();
  await published.close();
  await page.reload();
  await expect(page.getByRole("radio", { name: "Custom Permalink" })).toBeChecked();
  await expect(page.getByLabel("Slug kustom")).toHaveValue("tautan-blogger");
});

test("batas tabel menambah kolom dan baris dan menu konteks bekerja di sel", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1050 });
  const created = await create(page, "Draf tabel interaktif");
  await page.goto("/admin/posts/" + created.id);
  const editor = page.getByRole("textbox", { name: "Isi artikel" });
  await expect(editor).toBeEditable();
  await page.getByRole("button", { name: "Tabel", exact: true }).click();
  const table = editor.locator("table");
  const rows = table.getByRole("row");
  await expect(rows).toHaveCount(3);
  const edge = (await rows.first().getByRole("columnheader").nth(1).boundingBox())!;
  await page.mouse.move(edge.x + 1, edge.y + 2);
  await page.getByRole("button", { name: "Sisipkan kolom di sini" }).click();
  await expect(rows.first().getByRole("columnheader")).toHaveCount(4);

  const boundary = rows.nth(1);
  await expect(boundary).toBeInViewport({ ratio: 1 });
  const row = (await boundary.boundingBox())!;
  await page.mouse.move(row.x - 3, row.y + 1);
  await page.getByRole("button", { name: "Sisipkan baris di sini" }).click();
  await expect(rows).toHaveCount(4);

  await rows.nth(1).getByRole("cell").nth(2).click({ button: "right" });
  const menu = page.getByRole("menu", { name: "Menu konteks editor" });
  await menu.getByRole("menuitem", { name: "Table", exact: true }).click();
  await page.getByRole("menu", { name: "Table", exact: true }).getByRole("menuitem", { name: "Delete column" }).click();
  await expect(rows.first().getByRole("columnheader")).toHaveCount(3);
});

test("mode sumber menjaga ukuran kanvas dan dapat undo, redo, serta mengekspor", async ({ page, context }) => {
  const post = await create(page, "Ekspor Mode Sumber");
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/admin/posts/" + post.id);
  const visual = page.getByRole("textbox", { name: "Isi artikel" });
  await expect(visual).toBeEditable();
  await visual.fill("Isi awal");
  const baseline = await visual.evaluate((node) => {
    const style = getComputedStyle(node);
    return [style.fontSize, style.lineHeight];
  });
  const footer = page.locator('footer[aria-label="Statistik artikel"]');
  const bounds = (await footer.boundingBox())!;
  const sidebar = (await page.getByRole("complementary", { name: "Pengaturan artikel" }).boundingBox())!;
  expect(Math.abs(bounds.y + bounds.height - sidebar.y - sidebar.height)).toBeLessThanOrEqual(1);
  await page.getByRole("button", { name: "Markdown View" }).click();
  const markdown = page.getByRole("textbox", { name: "Markdown View", exact: true });
  await expect(markdown).toHaveValue(/Isi awal/);
  expect(await markdown.evaluate((node) => [getComputedStyle(node).fontSize, getComputedStyle(node).lineHeight])).toEqual(baseline);
  expect((await footer.boundingBox())!.y).toBeCloseTo(bounds.y, 0);
  const modeBar = page.getByRole("group", { name: "Mode tampilan editor" });
  const bar = (await modeBar.boundingBox())!;
  expect((await markdown.boundingBox())!.y - bar.y - bar.height).toBeCloseTo(0, 0);
  await markdown.fill("Baris pertama\n\nBaris baru");
  await expect(footer).toContainText("3 baris");
  const tools = page.getByRole("group", { name: "Toolbar sumber" });
  await tools.getByRole("button", { name: "Undo" }).click();
  await expect(markdown).toHaveValue(/Isi awal/);
  await tools.getByRole("button", { name: "Redo" }).click();
  await expect(markdown).toHaveValue("Baris pertama\n\nBaris baru");
  await tools.getByRole("button", { name: "Select All" }).click();
  await tools.getByRole("button", { name: "Copy" }).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe("Baris pertama\n\nBaris baru");
  await page.evaluate(() => navigator.clipboard.writeText("Teks clipboard"));
  await tools.getByRole("button", { name: "Paste" }).click();
  await expect(markdown).toHaveValue("Teks clipboard");
  await tools.getByRole("button", { name: "Undo" }).click();
  const download = page.waitForEvent("download");
  await tools.getByRole("button", { name: "Export File" }).click();
  expect((await download).suggestedFilename()).toBe("ekspor-mode-sumber.md");
  await page.getByRole("button", { name: "HTML View" }).click();
  const html = page.getByRole("textbox", { name: "HTML View" });
  await expect(html).toHaveValue(/Baris baru/);
  expect(await html.evaluate((node) => [getComputedStyle(node).fontSize, getComputedStyle(node).lineHeight])).toEqual(baseline);
  const htmlDownload = page.waitForEvent("download");
  await tools.getByRole("button", { name: "Export File" }).click();
  expect((await htmlDownload).suggestedFilename()).toBe("ekspor-mode-sumber.html");
  await page.getByRole("button", { name: "Compose View" }).click();
  await expect(visual).toContainText("Baris baru");
});

test("pemilih waktu dan salin permalink bekerja tanpa membuka tab", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.clock.setFixedTime(new Date("2026-12-03T03:30:00Z"));
  await page.goto("/admin/posts/new");
  await page.getByLabel("Judul artikel").fill("Jadwal Artikel");
  await page.getByRole("button", { name: "Salin URL" }).click();
  await expect(page.getByText("URL disalin", { exact: true })).toBeAttached();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/jadwal-artikel\.html$/);
  expect(context.pages()).toHaveLength(1);

  const picker = page.getByRole("button", { name: "Pilih tanggal dan waktu terbit" });
  await picker.click();
  const dialog = page.getByRole("group", { name: "Waktu terbit", exact: true });
  await expect(dialog.getByRole("button", { name: "3 Desember 2026", exact: true })).toHaveAttribute("aria-current", "date");
  await dialog.getByRole("button", { name: "4 Desember 2026", exact: true }).click();
  await chooseSingleSelect(dialog.getByRole("combobox", { name: "Jam", exact: true }), "10");
  await chooseSingleSelect(dialog.getByRole("combobox", { name: "Menit", exact: true }), "47");
  await dialog.getByRole("button", { name: "Terapkan" }).click();
  await expect(page.getByRole("button", { name: "Jadwalkan" })).toBeVisible();
  await picker.click();
  await dialog.getByRole("button", { name: "Reset" }).click();
  await expect(page.getByRole("button", { name: "Terbitkan" })).toBeVisible();
  await picker.click();
  const manual = dialog.getByLabel("Tanggal dan jam manual");
  await manual.fill("31/02/2027 08:30");
  await expect(dialog.getByRole("alert")).toBeVisible();
  await manual.fill("29/02/2028 08:30");
  await manual.press("Enter");
  await expect(page.getByRole("button", { name: "Jadwalkan" })).toBeVisible();
});

test("daftar modal bisa mencari dan membatalkan Trash, lalu daftar utama menuntaskan penghapusan", async ({ page }) => {
  const item = await create(page, "Undo khusus e2e");
  await page.goto("/admin/posts/new");
  await page.getByRole("button", { name: "Daftar artikel" }).click();
  const modal = page.getByRole("dialog", { name: "Daftar artikel" });
  await modal.getByRole("searchbox", { name: "Cari artikel" }).fill("Undo khusus e2e");
  const checkbox = modal.getByRole("checkbox", { name: "Pilih Undo khusus e2e" });
  await modal.getByRole("columnheader").getByRole("checkbox", { name: "Select All" }).click();
  await expect(checkbox).toBeChecked();
  await expect(modal.getByRole("columnheader", { name: "No." })).toBeVisible();
  await expect(modal.getByRole("columnheader", { name: "Actions" })).toBeVisible();
  await expect(modal.getByRole("link", { name: "Lihat Undo khusus e2e" })).toHaveAttribute("href", "/preview/article/" + item.id);
  await modal.getByRole("button", { name: "Hapus Undo khusus e2e", exact: true }).click();
  await page.getByRole("dialog", { name: "Konfirmasi penghapusan" }).getByRole("button", { name: "Hapus", exact: true }).click();
  await expect(checkbox).toHaveCount(0);
  await modal.getByRole("button", { name: "Undo" }).click();
  await expect(checkbox).toBeChecked();
  await modal.getByRole("button", { name: "Edit Undo khusus e2e", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(item.id + "$"));

  await page.goto("/admin/posts?q=Undo+khusus+e2e");
  await page.getByRole("button", { name: "Grid layout" }).click();
  const card = page.getByRole("article").filter({ has: page.getByRole("heading", { name: "Undo khusus e2e" }) });
  const overlay = card.getByRole("button", { name: "Hapus Undo khusus e2e", exact: true }).locator("../..");
  await page.mouse.move(0, 0);
  await expect(overlay).toHaveCSS("opacity", "0");
  await card.hover();
  await expect(overlay).toHaveCSS("opacity", "1");
  await page.getByRole("button", { name: "List layout" }).click();
  await expect(page.getByRole("columnheader", { name: "Aksi" })).toHaveCSS("text-align", "left");
  await page.getByRole("button", { name: "Aksi lainnya untuk Undo khusus e2e", exact: true }).click();
  await page.getByRole("button", { name: "Pindahkan ke Sampah", exact: true }).click();
  await page.getByRole("dialog", { name: "Konfirmasi penghapusan" }).getByRole("button", { name: "Hapus", exact: true }).click();
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await page.getByRole("columnheader").getByRole("checkbox", { name: "Select All" }).click();
  await page.getByRole("button", { name: "Hapus semua", exact: true }).click();
  const confirm = page.getByRole("dialog", { name: "Konfirmasi penghapusan" });
  const confirmButton = confirm.getByRole("button", { name: "Hapus", exact: true });
  await expect(confirmButton).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(confirm).toBeHidden();
  await expect(page.getByRole("button", { name: "Undo", exact: true })).toBeHidden();
  await page.getByRole("button", { name: "Hapus semua", exact: true }).click();
  await confirm.getByLabel("Ketik HAPUS untuk mengonfirmasi").fill("HAPUS");
  await confirmButton.click();
  await expect(page.getByRole("button", { name: "Undo", exact: true })).toBeVisible();
  await expect.poll(async () => {
    const response = await page.request.get(prefix + "/" + item.id);
    return (await response.json()).deletedAt;
  }).not.toBeNull();
  await page.goto("/admin/posts?trash=true&q=Undo+khusus+e2e");
  await expect(page.getByRole("link", { name: "Undo khusus e2e", exact: true })).toBeVisible();
});

test("badge Artikel dan Sampah sinkron setelah menghapus dan memulihkan satu artikel", async ({ page }) => {
  const title = "Siklus sampah " + randomUUID();
  await create(page, title);
  await page.goto("/admin/posts?q=" + encodeURIComponent(title));

  const tabs = page.getByRole("tablist", { name: "Status artikel", exact: true });
  const labels = ["Semua", "Terbit", "Terjadwal", "Draf", "Arsip", "Sampah"];
  const badge = (label: string) => tabs.getByRole("tab", { name: new RegExp("^" + label + " ") }).locator("span");
  await expect(tabs.getByRole("tab")).toHaveCount(labels.length);
  const counts = await Promise.all(labels.map(async (label) => {
    await expect(badge(label)).toHaveText(/^[0-9.]+$/);
    return Number((await badge(label).innerText()).replaceAll(".", ""));
  }));
  expect(counts[0]).toBe(counts.slice(1, 5).reduce((sum, count) => sum + count, 0));
  const expectCounts = async (expected: number[]) => {
    for (const [index, label] of labels.entries()) {
      await expect(badge(label)).toHaveText(new Intl.NumberFormat("id-ID").format(expected[index]));
    }
  };

  const openTrash = () => tabs.getByRole("tab", { name: /^Sampah / }).click();
  const openAll = () => tabs.getByRole("tab", { name: /^Semua / }).click();
  await openTrash();
  await expect(page.getByRole("heading", { name: "Sampah artikel" })).toBeVisible();
  await expectCounts(counts);
  for (const label of labels.slice(1, 5)) {
    const tab = tabs.getByRole("tab", { name: new RegExp("^" + label + " ") });
    await tab.click();
    await expect(tab).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("heading", { name: "Artikel", exact: true })).toBeVisible();
    await expectCounts(counts);
    await openTrash();
  }
  await openAll();

  await page.getByRole("button", { name: "Aksi lainnya untuk " + title, exact: true }).click();
  await page.getByRole("button", { name: "Pindahkan ke Sampah", exact: true }).click();
  await page.getByRole("dialog", { name: "Konfirmasi penghapusan" }).getByRole("button", { name: "Hapus", exact: true }).click();
  const afterDelete = counts.map((count, index) => index === 0 || index === 3 ? count - 1 : index === 5 ? count + 1 : count);
  await expectCounts(afterDelete);

  await openTrash();
  await expect(page.getByRole("heading", { name: "Sampah artikel" })).toBeVisible();
  await expectCounts(afterDelete);
  const trashBar = page.getByTestId("trash-bulk-actions");
  await page.getByRole("button", { name: "Grid layout" }).click();
  await expect(trashBar.locator(":scope > div > :first-child").getByRole("checkbox", { name: "Pilih Semua" })).toBeVisible();
  await page.getByRole("button", { name: "List layout" }).click();
  await expect(trashBar.getByRole("checkbox")).toHaveCount(0);
  const actions = trashBar.getByRole("button");
  await expect(actions).toHaveText(["Pulihkan terpilih", "Hapus terpilih", "Hapus semua"]);
  await expect(actions.nth(0)).toBeDisabled();
  await expect(actions.nth(1)).toBeDisabled();
  await expect(actions.nth(2)).toBeEnabled();
  await actions.nth(2).click();
  const confirmAll = page.getByRole("dialog", { name: "Konfirmasi penghapusan" });
  await expect(confirmAll).toContainText("termasuk di luar filter saat ini");
  await expect(confirmAll.getByRole("button", { name: "Hapus", exact: true })).toBeDisabled();
  await confirmAll.getByRole("button", { name: "Batal", exact: true }).click();
  const toolbar = page.getByTestId("posts-toolbar-actions");
  const controls = toolbar.locator(":scope > :not([popover])");
  await expect(controls).toHaveCount(4);
  await expect(controls.nth(0).getByRole("button", { name: "List layout" })).toBeVisible();
  await expect(controls.nth(0).getByRole("button", { name: "Grid layout" })).toBeVisible();
  await expect(controls.nth(1).getByRole("button", { name: "Filter" })).toBeVisible();
  await expect(controls.nth(2).getByRole("combobox", { name: "Urutkan" })).toBeVisible();
  await expect(controls.nth(3)).toHaveAccessibleName("Tulis artikel");
  await expect(page.getByText("Daftar artikel", { exact: true })).toHaveCount(0);
  await page.getByRole("checkbox", { name: "Pilih " + title, exact: true }).check();
  await expect(actions).toHaveText(["Pulihkan terpilih (1)", "Hapus terpilih (1)", "Hapus semua"]);
  await actions.nth(0).click();
  await expectCounts(counts);
  if (counts[5]) await expect(actions.nth(2)).toBeEnabled();
  else await expect(actions.nth(2)).toBeDisabled();

  await openAll();
  await expect(page.getByRole("link", { name: title, exact: true })).toBeVisible();
  await expectCounts(counts);

  await page.getByRole("button", { name: "Aksi lainnya untuk " + title, exact: true }).click();
  await page.getByRole("button", { name: "Pindahkan ke Sampah", exact: true }).click();
  await page.getByRole("dialog", { name: "Konfirmasi penghapusan" }).getByRole("button", { name: "Hapus", exact: true }).click();
  await expectCounts(afterDelete);
  await openTrash();
  await page.getByRole("checkbox", { name: "Select All", exact: true }).check();
  await expect(actions.nth(1)).toHaveText("Hapus terpilih (1)");
  await actions.nth(1).click();
  await page.getByRole("dialog", { name: "Konfirmasi penghapusan" }).getByRole("button", { name: "Hapus", exact: true }).click();
  await expectCounts(afterDelete.map((count, index) => index === 5 ? count - 1 : count));
});

test("riwayat menyusun Add, Autosave, Delete dan Restore dengan diff bernomor", async ({ page }) => {
  const post = await create(page, "Riwayat awal");
  const url = prefix + "/" + post.id;
  const updated = await page.request.patch(url, { headers: originHeader, data: {
    version: post.version, title: "Riwayat baru", reason: "autosave",
    contentJson: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Baris tambahan" }] }] },
  } });
  expect(updated.ok()).toBeTruthy();
  expect((await page.request.delete(url, { headers: originHeader })).status()).toBe(204);
  expect((await page.request.post(url + "/restore", { headers: originHeader })).ok()).toBeTruthy();
  await page.goto("/admin/posts/" + post.id);
  await page.getByRole("button", { name: "Riwayat revisi" }).click();
  const dialog = page.getByRole("dialog", { name: "Riwayat revisi" });
  const select = dialog.getByRole("combobox", { name: "Pilih revisi" });
  const options = await openSingleSelect(select);
  await expect(options.getByRole("option", { name: /^v1 · \d{2} .+ \d{4} \d{2}:\d{2}:\d{2} · Add$/ })).toBeAttached();
  await expect(options.getByRole("option", { name: /^v3 · .* · Delete$/ })).toBeAttached();
  await expect(options.getByRole("option", { name: /^v4 · .* · Restore$/ })).toBeAttached();
  await options.getByRole("option", { name: /^v2 · .* · Autosave$/ }).click();
  await expect(dialog.getByRole("columnheader", { name: /Original text/ })).toBeVisible();
  await expect(dialog.getByRole("columnheader", { name: /Changed text/ })).toBeVisible();
  await expect(dialog.getByText("Baris tambahan", { exact: true })).toBeVisible();
  await expect(dialog.getByText("2 baris ditambahkan · 1 baris dihapus")).toBeVisible();
});

test("daftar Artikel menerapkan pencarian dan filter, lalu dapat dimuat ulang secara manual", async ({ page }) => {
  const draft = await create(page, "Filter Otomatis Albatros");
  await create(page, "Filter Otomatis Banteng");
  await page.goto("/admin/posts");
  const search = page.getByPlaceholder("Judul atau permalink");
  await search.fill("Albatros");
  await expect(page.getByText("Filter Otomatis Albatros", { exact: true })).toBeVisible();
  await expect(page.getByText("Filter Otomatis Banteng", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Filter", exact: true }).click();
  await chooseSingleSelect(page.getByRole("combobox", { name: "Status", exact: true }), "published");
  await page.getByRole("button", { name: "Terapkan filter" }).click();
  await expect(page.getByText("Filter Otomatis Albatros", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Filter", exact: true }).click();
  await chooseSingleSelect(page.getByRole("combobox", { name: "Status", exact: true }), "draft");
  await page.getByRole("button", { name: "Terapkan filter" }).click();
  await expect(page.getByText("Filter Otomatis Albatros", { exact: true })).toBeVisible();
  const preview = page.getByRole("link", { name: "Lihat Filter Otomatis Albatros", exact: true });
  await expect(preview).toHaveAttribute("href", "/preview/article/" + draft.id);
  const tab = await page.context().newPage();
  await tab.goto("/preview/article/" + draft.id);
  await expect(tab.getByRole("heading", { name: "Filter Otomatis Albatros" })).toBeVisible();
  await tab.close();
  await page.getByRole("button", { name: "Grid layout" }).click();
  await expect(page.locator("article")).toHaveCount(1);
  await page.getByRole("button", { name: "List layout" }).click();
  await expect(page.getByRole("checkbox", { name: "Select All" })).toBeVisible();
  await create(page, "Filter Otomatis Albatros Baru");
  await page.getByRole("button", { name: "Filter", exact: true }).click();
  await page.getByRole("button", { name: "Terapkan filter" }).click();
  await expect(page.getByText("Filter Otomatis Albatros Baru", { exact: true })).toBeVisible();
});

test("mode checklist dan geometri video bertahan saat sumber disunting, disimpan, dan dimuat ulang", async ({ page }) => {
  await page.route((url) => ["www.youtube-nocookie.com", "player.vimeo.com"].includes(url.hostname), (route) =>
    route.fulfill({ contentType: "text/html", body: "<title>Video fixture</title>" }));
  const post = await create(page, "Checklist dan video");
  await page.goto("/admin/posts/" + post.id);
  const editor = page.getByRole("textbox", { name: "Isi artikel" });
  await editor.fill("Tugas yang selesai");
  await page.getByRole("button", { name: "Mode checklist" }).click();
  await page.getByRole("button", { name: "Strikethrough text when checked", exact: true }).click();
  const item = editor.locator('li[data-type="taskItem"]');
  await item.getByRole("checkbox").check();
  await expect(item.locator("p")).toHaveCSS("text-decoration-line", "line-through");
  expect(await item.evaluate((li) => {
    const label = li.querySelector("label")!.getBoundingClientRect();
    const paragraph = li.querySelector("p")!.getBoundingClientRect();
    return paragraph.left >= label.right && Math.abs(paragraph.top - label.top) < 2;
  })).toBe(true);

  await page.getByRole("button", { name: "Markdown View" }).click();
  const markdown = page.getByRole("textbox", { name: "Markdown View", exact: true });
  await expect(markdown).toHaveValue(/data-strike-checked="true"/);
  await markdown.fill(await markdown.inputValue() + '\n\n<figure data-embed=""><iframe src="https://youtu.be/dQw4w9WgXcQ"></iframe></figure>');
  await page.getByRole("button", { name: "Compose View" }).click();
  const video = editor.locator(".article-video-node");
  await video.hover();
  const tools = video.getByRole("group", { name: "Kontrol video" });
  await tools.getByRole("combobox", { name: "Ukuran video" }).click();
  await page.getByRole("option", { name: "Sedang 75%" }).click();
  await tools.getByRole("button", { name: "Rata Kanan" }).focus();
  await tools.getByRole("button", { name: "Rata Kanan" }).press("Enter");
  const handle = video.getByRole("button", { name: "Ubah ukuran video dari kiri" });
  await handle.press("ArrowLeft");
  await expect(tools.getByRole("combobox", { name: "Ukuran video" })).toHaveText("70%");
  await handle.scrollIntoViewIfNeeded();
  await handle.hover();
  const bounds = (await handle.boundingBox())!;
  const canvas = (await video.boundingBox())!;
  const x = bounds.x + bounds.width / 2;
  const y = bounds.y + bounds.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - canvas.width / 20, y, { steps: 4 });
  await page.mouse.up();
  await expect(tools.getByRole("combobox", { name: "Ukuran video" })).toHaveText("75%");
  await tools.getByRole("button", { name: "Edit URL video" }).click();
  const url = page.getByRole("dialog", { name: "Edit URL video" });
  await url.getByLabel("URL video", { exact: true }).fill("https://vimeo.com/12345");
  await url.getByRole("button", { name: "Simpan URL video" }).click();

  await page.getByRole("button", { name: "HTML View" }).click();
  const html = page.getByRole("textbox", { name: "HTML View", exact: true });
  await expect(html).toHaveValue(/data-width="75".*data-align="right".*player\.vimeo\.com\/video\/12345/);
  await page.getByRole("button", { name: "Simpan draf" }).click();
  await expect.poll(async () => (await (await page.request.get(prefix + "/" + post.id)).json()).contentHtml)
    .toContain('data-width="75" style="width:75%" data-align="right"');
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(editor.locator('ul[data-strike-checked="true"]')).toHaveCount(1);
  await item.locator("p").click();
  await page.getByRole("button", { name: "Mode checklist" }).click();
  await page.getByRole("button", { name: "Do not strikethrough text when checked", exact: true }).click();
  await expect(item.getByRole("checkbox")).toBeChecked();
  await expect(item.locator("p")).toHaveCSS("text-decoration-line", "none");
});

test("Paste memakai clipboard internal saat izin diblokir, dan tag dipisah dengan koma", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, "clipboard", { value: {
    readText: () => Promise.reject(new DOMException("Clipboard diblokir", "NotAllowedError")),
    writeText: () => Promise.reject(new DOMException("Clipboard diblokir", "NotAllowedError")),
  } }));
  const post = await create(page, "Clipboard dan tag");
  await page.goto("/admin/posts/" + post.id);
  await page.getByRole("textbox", { name: "Isi artikel" }).fill("Salin cadangan");
  await page.getByRole("button", { name: "Markdown View" }).click();
  const source = page.getByRole("textbox", { name: "Markdown View", exact: true });
  await expect(source).toHaveValue(/Salin cadangan/);
  const tools = page.getByRole("group", { name: "Toolbar sumber" });
  await tools.getByRole("button", { name: "Select All" }).click();
  await source.dispatchEvent("copy");
  await source.fill("");
  await tools.getByRole("button", { name: "Paste" }).click();
  await expect(source).toHaveValue(/Salin cadangan/);
  await tools.getByRole("button", { name: "Select All" }).click();
  await tools.getByRole("button", { name: "Copy" }).click();
  await source.fill("");
  await tools.getByRole("button", { name: "Paste" }).click();
  await expect(source).toHaveValue(/Salin cadangan/);
  await expect(page.getByText("Clipboard tidak dapat dibaca", { exact: false })).toHaveCount(0);

  await page.getByTestId("editor-tags-multiselect-trigger").click();
  const tags = page.getByTestId("editor-tags-multiselect-search");
  await tags.fill(" ai, AI ,claude, tutorial, ");
  await expect(page.getByRole("button", { name: /^Hapus tag / })).toHaveCount(3);
  await tags.press("Backspace");
  await expect(page.getByRole("button", { name: /^Hapus tag / })).toHaveCount(2);
  await tags.fill("baru");
  await tags.press("Enter");
  await expect(page.getByRole("button", { name: "Hapus tag baru" })).toBeVisible();
});

test("unggah sampul dan audio, gunakan kontrol player, lalu periksa artikel publik", async ({ page }) => {
  const post = await create(page, "Audio dan sampul");
  await page.goto("/admin/posts/" + post.id);
  const sidebar = page.getByRole("complementary", { name: "Pengaturan artikel" });
  const png = await sharp({ create: { width: 60, height: 36, channels: 3, background: "#2193a1" } }).png().toBuffer();
  const image = (name: string) => ({ name: name + "-" + post.id.slice(0, 8) + ".png", mimeType: "image/png", buffer: png });
  const direct = image("Sampul langsung");
  const first = image("Galeri satu");
  const second = image("Galeri dua");
  await sidebar.locator('input[type="file"]:not([multiple])').setInputFiles(direct);
  await expect(sidebar.getByText(imageUploadName)).toBeVisible();
  await sidebar.locator('input[type="file"][multiple]').setInputFiles([first, second]);
  const gallery = page.getByRole("dialog", { name: "Galeri sampul" });
  const galleryImages = gallery.getByRole("button", { name: imageUploadName });
  await expect(galleryImages.nth(1).locator("img")).toBeVisible();
  await galleryImages.first().click();
  await sidebar.getByLabel("Alt text sampul").fill("Sampul audio");
  await expect(sidebar.getByRole("img", { name: "Sampul audio" })).toBeVisible();

  const wav = Buffer.alloc(44 + 4 * 8000 * 2);
  wav.write("RIFF", 0);
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(8000, 24);
  wav.writeUInt32LE(16000, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(wav.length - 44, 40);

  await page.getByRole("button", { name: "Sisipkan Audio", exact: true }).click();
  const audio = page.getByRole("dialog", { name: "Sisipkan Audio", exact: true });
  await expect(audio.getByText("Unggah audio dari perangkat atau pilih dari pustaka")).toBeVisible();
  await expect(audio.getByText("Pilih audio dari pustaka", { exact: true })).toBeVisible();
  await expect(audio.getByText("Sisipkan URL audio", { exact: true })).toBeVisible();
  await audio.getByRole("button", { name: /Format audio yang didukung/ }).hover();
  await expect(page.getByRole("tooltip")).toContainText(".mp3, .wav, .ogg, .m4a, .aac, .flac");
  const audioFilename = "uji-audio-" + post.id + ".wav";
  await page.getByLabel("File audio dari perangkat").setInputFiles({ name: audioFilename, mimeType: "audio/wav", buffer: wav });
  const player = page.getByRole("group", { name: "Pemutar audio" });
  await expect(player.getByText("00:00 / 00:04")).toBeVisible();
  await chooseSingleSelect(player.getByRole("combobox", { name: "Kecepatan pemutaran", exact: true }), "1.5");
  await player.getByRole("button", { name: "Bisukan" }).click();
  await expect(player.getByRole("button", { name: "Aktifkan suara" })).toBeVisible();
  await player.getByLabel("Posisi pemutaran").press("End");
  await expect(player.getByText("00:04 / 00:04")).toBeVisible();
  await player.getByRole("button", { name: "Putar", exact: true }).click();
  await expect(player.getByRole("button", { name: "Jeda" })).toBeVisible();

  await page.getByRole("button", { name: "Terbitkan", exact: true }).click();
  await expect(page.getByText("Artikel terbit", { exact: true })).toBeVisible();
  await page.goto("/p/" + post.permalink);
  await expect(page.getByRole("group", { name: "Pemutar audio" }).getByText("00:00 / 00:04")).toBeVisible();
  await expect(page.getByRole("img", { name: "Sampul audio" })).toBeVisible();
  await page.goto("/admin/media");
  await page.getByLabel("Cari media").fill(audioFilename);
  const audioGroup = page.getByRole("region", { name: "Audio", exact: true });
  await expect(audioGroup.getByText("00:00 / 00:04")).toBeVisible();
  await audioGroup.getByRole("button", { name: "Putar audio", exact: true }).click();
  await expect(audioGroup.locator(".audio-library-bars")).toHaveAttribute("data-playing", "true");
  await audioGroup.getByRole("button", { name: "Bisukan audio", exact: true }).click();
  await expect(audioGroup.getByRole("button", { name: "Bunyikan audio", exact: true })).toBeVisible();
  await audioGroup.getByRole("button", { name: "Hentikan audio", exact: true }).click();
  await expect(audioGroup.getByText("00:00 / 00:04")).toBeVisible();
  await page.getByRole("button", { name: "List layout" }).click();
  const audioTable = page.getByRole("table", { name: "Audio" });
  await expect(audioTable.getByRole("columnheader", { name: "Durasi Suara" })).toBeVisible();
  await expect(audioTable.getByText("4 detik", { exact: true })).toBeVisible();
});

function pdfFixture() {
  const stream = "0.1 0.3 0.6 rg 60 60 480 680 re f";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 800] /Contents 5 0 R >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 800] /Contents 5 0 R >>",
    "<< /Length " + stream.length + " >>\nstream\n" + stream + "\nendstream",
  ];
  let body = "%PDF-1.4\n";
  const offsets = objects.map((object, index) => {
    const offset = body.length;
    body += (index + 1) + " 0 obj\n" + object + "\nendobj\n";
    return String(offset).padStart(10, "0") + " 00000 n \n";
  });
  const xref = body.length;
  body += "xref\n0 6\n0000000000 65535 f \n" + offsets.join("") +
    "trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n" + xref + "\n%%EOF\n";
  return Buffer.from(body);
}

test("PDF unggahan dan tautan dirender di editor, pratinjau, dan artikel publik", async ({ page }) => {
  const post = await create(page, "Pembaca dokumen PDF");
  const remote = "https://pdf.example.test/dokumen.pdf";
  const pdf = pdfFixture();
  const filename = "dokumen-ui-" + post.id + ".pdf";
  await page.route(remote, (route) => route.fulfill({
    contentType: "application/pdf", headers: { "Access-Control-Allow-Origin": "*" }, body: pdf,
  }));
  await page.goto("/admin/posts/" + post.id);
  const insert = page.getByRole("button", { name: "Sisipkan PDF", exact: true });
  await insert.click();
  await page.getByLabel("File PDF dari perangkat").setInputFiles({ name: filename, mimeType: "application/pdf", buffer: pdf });
  const editor = page.getByRole("textbox", { name: "Isi artikel" });
  const uploaded = editor.locator("article-pdf").first();
  await expect(uploaded.locator("canvas").first()).toBeVisible({ timeout: 20_000 });
  await uploaded.hover();
  await page.getByRole("combobox", { name: "Ukuran PDF", exact: true }).click();
  await page.getByRole("listbox", { name: "Ukuran PDF" }).getByRole("option", { name: "Kecil" }).click();
  await page.getByRole("combobox", { name: "Perataan PDF", exact: true }).click();
  await page.getByRole("listbox", { name: "Perataan PDF" }).getByRole("option", { name: "Rata kanan" }).click();
  await page.getByRole("button", { name: "Perbesar PDF", exact: true }).click();
  await expect(uploaded).toHaveAttribute("data-pdf-size", "small");
  await expect(uploaded).toHaveAttribute("data-pdf-align", "right");
  await expect(uploaded).toHaveAttribute("data-pdf-zoom", "125");

  await insert.click();
  await page.getByRole("button", { name: "Pilih PDF dari pustaka" }).click();
  await page.getByRole("button", { name: filename, exact: true }).click();
  await expect(editor.locator("article-pdf")).toHaveCount(2);

  await insert.click();
  await page.getByLabel("URL PDF", { exact: true }).fill(remote);
  await page.getByRole("button", { name: "Sisipkan URL PDF" }).click();
  await expect(editor.locator("article-pdf")).toHaveCount(3);
  await expect(editor.locator('article-pdf[data-pdf-source="' + remote + '"]').locator("canvas").first()).toBeVisible();

  await page.getByRole("button", { name: "Preview", exact: true }).click();
  const preview = page.frameLocator('iframe[title="Live preview artikel"]').locator("article-pdf").first();
  await expect(preview.locator("canvas").first()).toBeVisible({ timeout: 15_000 });
  await page.getByRole("dialog", { name: "Preview" }).getByRole("button", { name: "Tutup", exact: true }).click();

  await page.getByRole("button", { name: "Terbitkan", exact: true }).click();
  await expect(page.getByText("Artikel terbit", { exact: true })).toBeVisible();
  await page.goto("/p/" + post.permalink);
  const reader = page.locator('article-pdf[data-pdf-size="small"]');
  await expect(reader.locator("canvas").first()).toBeVisible();
  const viewport = reader.getByRole("region", { name: "Pembaca dokumen PDF" });
  await expect(viewport).toHaveCSS("overflow-y", "auto");
  expect(await viewport.evaluate((node) => node.scrollHeight > node.clientHeight)).toBe(true);
  await reader.getByRole("button", { name: "Perbesar PDF" }).click();
  await expect(reader.locator("output")).toHaveText("150%");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Ganti tema" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await reader.getByRole("button", { name: "Tampilan lebar" }).click();
  const dialog = page.getByRole("dialog", { name: "Tampilan lebar PDF" });
  await expect(dialog).toBeVisible();
  expect((await dialog.boundingBox())!.width).toBeLessThan(390);
  await dialog.getByRole("region").evaluate((node) => { node.scrollTop = node.scrollHeight; });
  await expect.poll(() => dialog.getByRole("region").evaluate((node) => node.scrollTop)).toBeGreaterThan(0);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  const embedded = page.locator('article-pdf[data-pdf-source="' + remote + '"]');
  await embedded.scrollIntoViewIfNeeded();
  await expect(embedded.locator("canvas").first()).toBeVisible();
  await page.goto("/admin/media");
  await page.getByLabel("Cari media").fill(filename);
  await page.getByRole("button", { name: "List layout" }).click();
  const documents = page.getByRole("table", { name: "Dokumen" });
  await expect(documents.getByRole("columnheader", { name: "Ukuran Halaman" })).toBeVisible();
  await expect(documents.getByText("2 halaman", { exact: true })).toBeVisible();
  await documents.getByRole("button", { name: "Lihat " + filename, exact: true }).click();
  const viewer = page.getByRole("dialog", { name: filename, exact: true });
  await expect(viewer.getByText("Halaman 1 / 2")).toBeVisible();
  await expect(viewer.getByRole("link", { name: "Buka PDF" })).toHaveCount(0);
  await viewer.getByRole("button", { name: "Sesuaikan lebar" }).click();
  await expect(viewer.getByRole("button", { name: "Sesuaikan lebar" })).toHaveAttribute("aria-pressed", "true");
  await viewer.getByRole("button", { name: "Tampilan lebar" }).click();
  const expanded = page.getByRole("dialog", { name: "Tampilan lebar PDF" });
  await expect(expanded).toBeVisible();
  await expanded.getByRole("button", { name: "Perkecil tampilan lebar" }).click();
  await viewer.getByRole("button", { name: "Tutup penampil dokumen" }).click();
  await expect(viewer).toBeHidden();
});

test("kecepatan video berfungsi di editor, live preview, dan artikel publik", async ({ page }) => {
  const fixture = await readFile("tests/fixtures/color-sample.mp4");
  await page.route("https://video.example.com/sample.mp4", (route) => route.fulfill({ contentType: "video/mp4", body: fixture }));
  const post = await create(page, "Kecepatan video");
  await page.goto("/admin/posts/" + post.id);
  await page.getByRole("button", { name: "Video", exact: true }).click();
  const insert = page.getByRole("dialog", { name: "Sisipkan video", exact: true });
  await insert.getByRole("button", { name: /^Format video yang didukung/ }).hover();
  await expect(page.getByRole("tooltip")).toHaveText("Format video yang didukung: .mp4, .webm, .ogg, .mov, .mkv");
  await expect(insert.getByText("Unggah video dari perangkat atau pilih dari pustaka.")).toBeVisible();
  await expect(insert.getByRole("button", { name: "Pilih video dari pustaka" })).toBeVisible();
  await insert.getByRole("button", { name: "Tutup" }).click();
  await page.getByRole("button", { name: "Embed", exact: true }).click();
  const embed = page.getByRole("dialog", { name: "Embed video", exact: true });
  await embed.getByLabel("URL video").fill("https://video.example.com/sample.mp4");
  await embed.getByRole("button", { name: "Sisipkan", exact: true }).click();

  const speed = page.getByRole("combobox", { name: "Kecepatan pemutaran", exact: true });
  const speeds = await openSingleSelect(speed);
  await expect(speeds.getByRole("option")).toHaveText(["0.25x", "0.5x", "0.75x", "1x", "1.25x", "1.5x", "1.75x", "2x", "2.5x", "3x", "3.5x", "4x"]);
  await expect(page.locator(".article-video-bar").getByRole("button", { name: "Layar penuh" })).toHaveAccessibleName("Layar penuh");
  await speeds.getByRole("option", { name: "0.25x", exact: true }).click();
  await expect(page.locator("video")).toHaveJSProperty("playbackRate", 0.25);
  await page.getByRole("button", { name: "Preview", exact: true }).click();
  const preview = page.frameLocator('iframe[title="Live preview artikel"]');
  await chooseSingleSelect(preview.getByRole("combobox", { name: "Kecepatan pemutaran", exact: true }), "4");
  await expect(preview.locator("video")).toHaveJSProperty("playbackRate", 4);
  await page.getByRole("dialog", { name: "Preview" }).getByRole("button", { name: "Tutup", exact: true }).click();

  await page.getByRole("button", { name: "Terbitkan", exact: true }).click();
  await expect(page.getByText("Artikel terbit", { exact: true })).toBeVisible();
  await page.goto("/p/" + post.permalink);
  await chooseSingleSelect(page.getByRole("combobox", { name: "Kecepatan pemutaran", exact: true }), "2.5");
  await expect(page.locator("video")).toHaveJSProperty("playbackRate", 2.5);
});

test("pintasan toolbar mengubah format dan menampilkan bantuan", async ({ page }) => {
  const post = await create(page, "Pintasan toolbar");
  await page.goto("/admin/posts/" + post.id);
  const editor = page.getByRole("textbox", { name: "Isi artikel" });
  await expect(editor).toHaveAttribute("contenteditable", "true");
  await editor.fill("Teks pintasan");
  await editor.press("Control+a");
  await editor.press("Control+Alt+b");
  await expect(editor.locator("strong")).toHaveText("Teks pintasan");
  await editor.press("Control+Alt+3");
  await expect(editor.locator("p")).toHaveCSS("text-align", "right");
  await editor.press("Control+Alt+i");
  const image = page.getByRole("dialog", { name: "Sisipkan gambar" });
  await image.getByRole("button", { name: /^Format gambar yang didukung/ }).hover();
  await expect(page.getByRole("tooltip")).toContainText(".avif, .heic, .heif");
  await expect(image).toBeVisible();
  await image.getByRole("button", { name: "Tutup" }).click();
  await page.getByRole("group", { name: "Toolbar editor", exact: true }).getByRole("button", { name: "Gambar", exact: true }).hover();
  await expect(page.getByRole("tooltip")).toContainText("Ctrl+Alt+I");
  await editor.press("Control+/");
  await expect(page.getByRole("dialog", { name: "Bantuan shortcut" }).getByText("Ctrl+Alt+Enter")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Terbitkan", exact: true })).toHaveText("Terbitkan");
});

test("Pustaka media membuka PDF inline dan mempertahankan bingkai seleksi", async ({ page }) => {
  const pdf = new PDFDocument();
  pdf.text("Halaman pertama").addPage().text("Halaman kedua");
  pdf.end();
  const chunks: Buffer[] = [];
  for await (const chunk of pdf) chunks.push(Buffer.from(chunk));

  const filename = "PDF E2E " + randomUUID() + ".pdf";
  const endpoint = "/api/admin/media";
  const uploaded = await page.request.post(endpoint, {
    headers: { ...originHeader, "Content-Type": "application/pdf", "X-Filename": filename },
    data: Buffer.concat(chunks),
  });
  expect(uploaded.status()).toBe(202);
  const { id } = await uploaded.json();
  try {
    await expect.poll(async () => (await (await page.request.get(endpoint + "/" + id)).json()).status,
      { timeout: 20_000 }).toBe("ready");
    const { url } = await (await page.request.get(endpoint + "/" + id)).json();
    const preview = url + "?preview=1";
    const response = await page.request.get(preview, { headers: { Range: "bytes=0-4" } });
    expect(response.status()).toBe(206);
    expect(response.headers()).toMatchObject({
      "content-type": "application/pdf",
      "content-disposition": "inline",
      "x-frame-options": "SAMEORIGIN",
      "x-content-type-options": "nosniff",
      "content-security-policy": expect.stringContaining("frame-ancestors 'self'"),
    });
    expect(await response.text()).toBe("%PDF-");
    const download = await page.request.head(url + "?download=1");
    expect(download.headers()["content-disposition"]).toMatch(/^attachment;/);
    expect(download.headers()["x-frame-options"]).toBe("DENY");

    // Headless browsers may advertise no native PDF plugin; test iframe wiring separately from rendering.
    await page.addInitScript(() => Object.defineProperty(navigator, "pdfViewerEnabled", { value: true }));
    await page.goto("/admin/media");
    const filenameButton = page.getByRole("button", { name: new RegExp(filename) });
    await filenameButton.click();
    const dialog = page.getByTestId("media-detail-dialog");
    await expect(dialog.getByTestId("media-pdf-preview")).toHaveAttribute("src", preview + "#view=FitH");
    await expect(dialog.getByRole("link", { name: "Unduh" })).toHaveAttribute("href", url + "?download=1");
    await dialog.getByRole("button", { name: "Tutup" }).click();

    const bar = page.getByTestId("media-bulk-bar");
    const select = bar.getByRole("checkbox", { name: "Pilih Semua" });
    const appearance = (control: typeof bar) => control.evaluate((element) => {
      const style = getComputedStyle(element);
      return { width: style.borderTopWidth, color: style.borderTopColor, radius: style.borderTopLeftRadius,
        background: style.backgroundColor, shadow: style.boxShadow, padding: style.padding, align: style.alignItems };
    });
    const unchecked = await appearance(bar);
    expect(parseFloat(unchecked.width)).toBeGreaterThan(0);
    expect(parseFloat(unchecked.radius)).toBeGreaterThan(0);
    await expect(bar.getByRole("button", { name: "Hapus terpilih" })).toBeDisabled();
    const initialHeight = await bar.evaluate((element) => element.getBoundingClientRect().height);
    await select.click();
    await expect(select).toBeChecked();
    await expect(bar.getByRole("button", { name: /Hapus terpilih \(\d+\)/ })).toBeEnabled();
    expect(await appearance(bar)).toEqual(unchecked);
    expect(await bar.evaluate((element) => element.getBoundingClientRect().height)).toBe(initialHeight);
    await select.click();
    await expect(select).not.toBeChecked();
    expect(await appearance(bar)).toEqual(unchecked);

    await page.goto("/admin/posts");
    const articlesBar = page.locator(".ui-bulk").filter({ has: page.getByRole("button", { name: "Hapus terpilih" }) });
    expect(await appearance(articlesBar)).toEqual(unchecked);

    const trashed = await page.request.patch(endpoint, { headers: originHeader, data: { ids: [id], action: "trash" } });
    expect(trashed.ok()).toBeTruthy();
    await page.goto("/admin/media");
    await page.getByRole("tab", { name: /^(?:Sampah|Trash)(?: |$)/ }).click();
    await expect(filenameButton).toBeVisible();
    expect(await appearance(bar)).toEqual(unchecked);
    await select.click();
    await expect(select).toBeChecked();
    expect(await appearance(bar)).toEqual(unchecked);
  } finally {
    const trashed = await page.request.patch(endpoint, { headers: originHeader, data: { ids: [id], action: "trash" } });
    if (trashed.ok()) await page.request.delete(endpoint + "/" + id, { headers: originHeader });
  }
});

test("Pustaka media mengelola seleksi, Undo, dan Trash", async ({ page }) => {
  await page.goto("/admin/media");
  await page.getByRole("button", { name: "Unggah Media", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Unggah Media" }).getByLabel("File media")).toBeVisible();
  await page.getByRole("button", { name: "Ekstensi file yang didukung" }).focus();
  await expect(page.getByRole("tooltip")).toContainText(".pdf, .doc, .docx");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "List layout" }).click();
  await expect(page.getByRole("table")).toHaveCount(5);
  await page.getByRole("button", { name: "Filter", exact: true }).click();
  await chooseSingleSelect(page.getByRole("combobox", { name: "Jenis media", exact: true }), "image");
  await page.getByRole("button", { name: "Terapkan", exact: true }).click();
  await page.getByRole("button", { name: "Sort", exact: true }).click();
  await page.getByRole("button", { name: "Nama A–Z", exact: true }).click();
  await page.getByLabel("Cari media").fill("Gambar E2E");
  const images = page.getByRole("table", { name: "Gambar", exact: true });
  const item = images.getByRole("row").filter({ hasText: "Gambar E2E" });
  await expect(item).toContainText("Penulis Browser");
  await expect(images.getByRole("columnheader", { name: "Ukuran Pixel" })).toHaveCSS("text-align", "left");
  await expect(item).toContainText("16 × 16 px");
  await expect(images.getByRole("columnheader", { name: "Tipe", exact: true })).toBeVisible();
  await expect(item.getByRole("cell", { name: "Gambar", exact: true })).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "Pilih semua Gambar" })).toBeVisible();
  await item.getByRole("button", { name: "Edit info Gambar E2E" }).click();
  await page.getByRole("dialog").getByLabel("Nama file").fill("Gambar E2E Diubah");
  await page.getByRole("button", { name: "Simpan info" }).click();
  await expect(item).toContainText("Gambar E2E Diubah");
  await page.getByRole("checkbox", { name: "Pilih semua Gambar", exact: true }).click();
  await expect(item.getByRole("checkbox")).toBeChecked();
  await page.getByRole("button", { name: "Hapus Semua", exact: true }).click();
  await page.getByRole("button", { name: "Lanjutkan", exact: true }).click();
  await page.getByRole("button", { name: "Ya, Hapus", exact: true }).click();
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(item).toBeVisible();
  await page.getByRole("button", { name: "Hapus Terpilih (1)", exact: true }).click();
  await page.getByRole("button", { name: "Ya, Hapus", exact: true }).click();
  await expect(item).toHaveCount(0, { timeout: 6500 });
  await expect(page.getByRole("button", { name: "Undo", exact: true })).toBeHidden();
  await page.getByRole("tab", { name: /^(?:Sampah|Trash)(?: |$)/ }).click();
  await item.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Pulihkan", exact: true }).click();
  await expect(item).toHaveCount(0);
  await page.getByRole("tab", { name: /^(?:Gambar|Images)(?: |$)/ }).click();
  await expect(item).toBeVisible();

  const image = await sharp({ create: { width: 37, height: 23, channels: 3, background: "navy" } }).webp().toBuffer();
  await page.route(`**/uploads/2026/12/${mediaId}.webp`, (route) => route.fulfill({ contentType: "image/webp", body: image }));
  await page.route(/\/api\/admin\/media\?/, async (route) => {
    const response = await route.fetch();
    const rows = await response.json() as Record<string, unknown>[];
    await route.fulfill({ response, json: rows.map((row) => row.id === mediaId ? { ...row, width: null, height: null } : row) });
  });
  await page.reload();
  await page.getByLabel("Cari media").fill("Gambar E2E");
  await page.getByRole("button", { name: "List layout" }).click();
  await expect(item).toContainText("37 × 23 px");

  const db = getDb();
  const id = randomUUID();
  const clip = await readFile("tests/fixtures/color-sample.mp4");
  await db.insert(media).values({
    id, kind: "video", status: "ready", storagePath: "2026/12/" + id + ".mp4",
    mimeType: "video/mp4", originalName: "Video metadata " + id, sizeBytes: BigInt(clip.length), uploaderId: user,
  });
  try {
    await page.route(`**/uploads/2026/12/${id}.mp4`, (route) => route.fulfill({ contentType: "video/mp4", body: clip }));
    await page.getByLabel("Cari media").fill("Video metadata " + id);
    await page.getByRole("button", { name: "Filter", exact: true }).click();
    await chooseSingleSelect(page.getByRole("combobox", { name: "Jenis media", exact: true }), "video");
    await page.getByRole("button", { name: "Terapkan", exact: true }).click();
    const row = page.getByRole("row").filter({ hasText: "Video metadata " + id });
    await expect(row).toContainText("96 × 64 px");
    await page.getByRole("button", { name: "Grid layout" }).click();
    await expect(page.getByRole("region", { name: "Video", exact: true })).toContainText("96 × 64 px");
    await expect(page.getByRole("checkbox", { name: "Pilih Semua", exact: true })).toBeVisible();
  } finally { await db.delete(media).where(eq(media.id, id)); }
});

test("Karakter khusus dapat dipilih dari dropdown toolbar", async ({ page }) => {
  const post = await create(page, "Dropdown simbol");
  await page.goto("/admin/posts/" + post.id);
  const editor = page.getByRole("textbox", { name: "Isi artikel" });
  await expect(editor).toBeEditable();
  await editor.fill("Harga ");
  await editor.press("End");
  const tool = page.getByRole("button", { name: "Karakter khusus", exact: true });
  await tool.click();
  const dropdown = page.getByRole("dialog", { name: "Karakter khusus" });
  await expect(dropdown.getByRole("heading", { name: "Mata Uang" })).toBeVisible();
  await expect.poll(async () => (await dropdown.boundingBox())!.y).toBeGreaterThan((await tool.boundingBox())!.y);
  await dropdown.getByRole("button", { name: "₩", exact: true }).click();
  await expect(editor).toContainText("Harga ₩");
});

test("preset daftar dan kontrol blok kode bertahan dari Compose ke artikel publik", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const post = await create(page, "Preset daftar dan blok kode");
  await page.goto("/admin/posts/" + post.id);
  const editor = page.getByRole("textbox", { name: "Isi artikel" });
  await page.getByRole("button", { name: "HTML View", exact: true }).click();
  await page.getByRole("textbox", { name: "HTML View" }).fill(
    "<ul><li><p>Bullet pertama</p></li><li><p>Bullet kedua</p></li><li><p>Bullet ketiga</p></li></ul>" +
    "<ol><li><p>Nomor pertama</p></li><li><p>Nomor kedua</p><ol><li><p>Subnomor pertama</p></li><li><p>Subnomor kedua</p><ol><li><p>Subsubnomor</p></li></ol></li></ol></li></ol>" +
    '<p>Tugas baru</p><pre data-language="typescript"><code>const value: number = 1;</code></pre>',
  );
  await page.getByRole("button", { name: "Compose View", exact: true }).click();

  await editor.getByText("Bullet pertama", { exact: true }).click();
  await page.getByRole("button", { name: "Bullet Library", exact: true }).click();
  await expect(page.getByRole("group", { name: "Preset bullet" }).getByRole("button")).toHaveCount(6);
  await page.getByRole("button", { name: "❖ → ➢ → ■" }).click();
  await editor.getByText("Bullet kedua", { exact: true }).click();
  await editor.press("Tab");
  await editor.getByText("Bullet ketiga", { exact: true }).click();
  await editor.press("Tab");
  await editor.press("Tab");
  const bullets = editor.locator('ul[data-list-preset="diamond"]');
  await expect(bullets).toHaveCSS("list-style-type", '"❖ "');
  await expect(bullets.locator("ul").first()).toHaveCSS("list-style-type", '"➢ "');
  await expect(bullets.locator("ul").last()).toHaveCSS("list-style-type", '"■ "');
  await editor.press("Shift+Tab");
  await expect(bullets.locator("ul")).toHaveCount(1);

  await editor.getByText("Subsubnomor", { exact: true }).click();
  await page.getByRole("button", { name: "Preset numbered list" }).click();
  await expect(page.getByRole("group", { name: "Preset penomoran" }).getByRole("button")).toHaveCount(6);
  await page.getByRole("button", { name: "1. → 1.1. → 1.1.1." }).click();
  const outline = editor.locator('ol[data-list-preset="outline"]');
  await expect(outline).toHaveCount(1);
  expect(await outline.locator("li").last().evaluate((item) => getComputedStyle(item, "::marker").content)).toContain("counters(article-outline");

  await editor.getByText("Tugas baru").click();
  await page.getByRole("button", { name: "Bullet Library", exact: true }).click();
  await page.getByRole("button", { name: "Checklist menu", exact: true }).click();
  await page.getByRole("button", { name: "Dengan coretan", exact: true }).click();
  const task = editor.locator("li[data-type=taskItem]");
  await task.getByRole("checkbox").check();
  await expect(task.locator("p")).toHaveCSS("text-decoration-line", "line-through");

  const block = editor.locator(".article-code-block");
  await expect(block.locator(".code-syntax-token").first()).toHaveText("const");
  const composeControls = block.locator("article-code-toolbar");
  await page.mouse.move(0, 0);
  await expect(composeControls).toHaveCSS("opacity", "0");
  await expect(composeControls).toHaveCSS("pointer-events", "none");
  await expect(block.locator("pre")).toHaveCSS("padding-top", "12px");
  await block.hover();
  await expect(composeControls).toHaveCSS("opacity", "1");
  await expect(composeControls).toHaveCSS("top", "8px");
  await block.getByRole("button", { name: "Bahasa kode" }).click();
  await page.mouse.move(0, 0);
  await expect(composeControls).toHaveCSS("opacity", "1");
  await block.getByRole("searchbox").fill("Bahasa Contoh");
  await block.getByRole("searchbox").press("Enter");
  await expect(block.getByRole("button", { name: "Bahasa kode" })).toHaveText("Bahasa Contoh");
  await block.hover();
  await block.getByRole("button", { name: "Wrap code" }).click();
  await expect(block.locator("pre")).toHaveCSS("white-space", "pre-wrap");
  await block.getByRole("button", { name: "Salin kode" }).click();
  await expect(block.getByRole("button", { name: "Disalin" })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("const value: number = 1;");
  await block.getByRole("button", { name: "Opsi blok kode" }).click();
  await page.mouse.move(0, 0);
  await expect(composeControls).toHaveCSS("opacity", "1");
  await block.getByRole("textbox", { name: "Caption / nama file" }).fill("contoh.ts");
  await block.getByRole("button", { name: "Simpan caption" }).click();

  await page.getByRole("button", { name: "Markdown View", exact: true }).click();
  const markdown = page.getByRole("textbox", { name: "Markdown View" });
  const source = await markdown.inputValue();
  for (const attribute of ['data-list-preset="diamond"', 'data-list-preset="outline"', 'data-language="Bahasa Contoh"',
    'data-strike-checked="true"', 'data-wrap-code="true"', 'data-filename="contoh.ts"']) expect(source).toContain(attribute);
  await markdown.fill(source + "\n\nTersimpan dari Markdown.");
  await page.getByRole("button", { name: "Compose View", exact: true }).click();
  await expect(block.getByRole("button", { name: "Bahasa kode" })).toHaveText("Bahasa Contoh");
  await page.getByRole("button", { name: "Terbitkan", exact: true }).click();
  await expect(page.getByText("Artikel terbit", { exact: true })).toBeVisible();
  await page.goto("/p/" + post.permalink);

  const publicBody = page.locator("[data-article-body]");
  await expect(publicBody.locator('ul[data-list-preset="diamond"] ul')).toHaveCSS("list-style-type", '"➢ "');
  await expect(publicBody.locator('ol[data-list-preset="outline"]')).toBeVisible();
  const publicBlock = publicBody.locator(".article-code-block");
  await expect(publicBlock.locator("pre")).toHaveCSS("white-space", "pre-wrap");
  await expect(publicBlock.locator("pre")).toHaveAttribute("data-language", "Bahasa Contoh");
  await expect(publicBlock.locator("pre")).toHaveCSS("padding-top", "12px");
  const controls = publicBlock.locator("article-code-toolbar");
  await page.mouse.move(0, 0);
  await expect(controls).toHaveCSS("opacity", "0");
  await publicBlock.hover();
  await expect(controls).toHaveCSS("opacity", "1");
  await expect(controls.getByText("Bahasa Contoh", { exact: true })).toBeVisible();
  await expect(controls.getByRole("button")).toHaveCount(1);
  await controls.getByRole("button", { name: "Copy", exact: true }).click();
  await expect(controls.getByRole("button", { name: "Disalin" })).toBeVisible();
  await expect(publicBlock.getByRole("button")).toHaveCount(1);
  await publicBlock.getByRole("button", { name: "Copy", exact: true }).click();
  await expect(publicBlock.getByRole("button", { name: "Disalin" })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("const value: number = 1;");
  await page.getByRole("button", { name: "Ganti tema" }).click();
  await expect(publicBlock.getByRole("button", { name: /Copy|Disalin/ })).toBeVisible();
});

test("profil penulis menampilkan 12 artikel per halaman dan pencarian mengikuti cakupan", async ({ page }) => {
  const db = getDb();
  const other = randomUUID();
  await db.insert(users).values({ id: other, name: "Penulis Lain", email: other + "@example.com" });
  try {
    const profile = await page.request.patch("/api/auth/profile", {
      headers: originHeader,
      data: { action: "update", name: "Penulis Browser", bio: "Bio untuk profil publik.",
        linkedin: "https://www.linkedin.com/in/penulis-browser", avatarUrl: "https://example.com/photo.png" },
    });
    expect(profile.ok()).toBe(true);
    const entry = { categoryId: category, coverMediaId: mediaId, excerpt: "Ringkasan artikel.", status: "published",
      contentJson: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Contoh isi artikel." }] }] },
      contentHtml: "<p>Contoh isi artikel.</p>", publishedAt: new Date("2026-01-01T00:00:00Z") };
    const prefix = "profil-" + randomUUID();
    await db.insert(posts).values([
      ...Array.from({ length: 36 }, (_, index) => ({ ...entry, authorId: user, title: "Panduan Kompas " + index, permalink: prefix + "-" + index })),
      { ...entry, authorId: other, title: "Tutorial Xylophone", permalink: prefix + "-lain" },
      { ...entry, authorId: other, title: "Tutorial Xylophone draf", permalink: prefix + "-draf", status: "draft" },
    ]);
    await page.goto("/p/" + prefix + "-1");
    await page.getByRole("link", { name: "Penulis Browser", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Penulis Browser", exact: true })).toBeVisible();
    await expect(page.getByText("Bio untuk profil publik.")).toBeVisible();
    await expect(page.getByRole("link", { name: "LinkedIn" })).toHaveAttribute("href", "https://www.linkedin.com/in/penulis-browser");
    await expect(page.locator('header img[src="https://example.com/photo.png"]')).toHaveCount(1);
    await expect(page.locator("main article")).toHaveCount(12);
    const pagination = page.getByRole("navigation", { name: "Halaman artikel" });
    await expect(pagination.getByRole("link", { name: "3", exact: true })).toBeVisible();
    await pagination.getByRole("link", { name: "Halaman berikutnya" }).click();
    await expect(page).toHaveURL(/page=2/);
    await expect(pagination.locator('[aria-current="page"]')).toHaveText("2");
    const keyword = page.getByRole("searchbox", { name: "Kata kunci pencarian" });
    await keyword.fill("Xylophone");
    await keyword.press("Enter");
    await expect(page.locator("main article")).toHaveCount(0);
    await chooseSingleSelect(page.getByRole("combobox", { name: "Cakupan pencarian" }), "all");
    await page.getByRole("button", { name: "Cari", exact: true }).click();
    await expect(page.locator("main article")).toHaveCount(1);
    await expect(page.getByRole("heading", { name: "Tutorial Xylophone" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Penulis Lain" })).toBeVisible();
    await expect(pagination).toHaveCount(0);
  } finally {
    await db.delete(posts).where(eq(posts.authorId, other));
    await db.delete(users).where(eq(users.id, other));
  }
});

test("spasi kustom dan komentar inline bertahan di Compose tanpa bocor ke artikel publik", async ({ page }) => {
  const post = await create(page, "Spasi dan komentar inline");
  await page.goto("/admin/posts/" + post.id);
  const editor = page.getByRole("textbox", { name: "Isi artikel" });
  await expect(editor).toHaveAttribute("contenteditable", "true");
  await editor.fill("Paragraf untuk dikomentari");
  await editor.press("End");
  await editor.press("Shift+Home");
  await expect.poll(() => page.evaluate(() => getSelection()?.toString())).toBe("Paragraf untuk dikomentari");
  await editor.press("Shift+F10");
  await page.getByRole("menuitem", { name: "Format", exact: true }).click();
  await page.getByRole("menuitem", { name: "Comment", exact: true }).click();
  const composer = page.getByRole("dialog", { name: "Comment", exact: true });
  await composer.getByRole("textbox", { name: "Catatan untuk editor" }).fill("Catatan privat untuk draf");
  await composer.getByRole("button", { name: "Sisipkan" }).click();
  const marker = editor.locator("[data-comment-id]");
  await expect(marker).toHaveText("Paragraf untuk dikomentari");
  const card = page.getByRole("dialog", { name: "Komentar editor" });
  await expect(card).toBeHidden();
  await marker.hover();
  await expect(card).toContainText("Catatan privat untuk draf");
  await page.getByRole("button", { name: "Daftar artikel" }).hover();
  await expect(card).toBeHidden();
  await marker.click();
  await card.getByRole("button", { name: "Reaksi 👍" }).click();
  await expect(card.getByRole("button", { name: "Reaksi 👍" })).toHaveAttribute("aria-pressed", "true");
  await card.getByLabel("Opsi komentar").click();
  await card.getByRole("button", { name: "Balas" }).click();
  await card.getByRole("button", { name: "Terima kasih!" }).click();
  await card.getByRole("button", { name: "Balas", exact: true }).click();
  await expect(card).toContainText("Terima kasih!");
  await card.getByRole("button", { name: "Selesaikan komentar" }).click();
  await expect(marker).toHaveAttribute("data-resolved", "true");
  await page.getByRole("button", { name: "Jarak Baris", exact: true }).click();
  await expect(card).toBeHidden();
  await page.getByRole("button", { name: "Custom spacing" }).click();
  await page.getByRole("spinbutton", { name: "Jarak baris" }).fill("1.75");
  await page.getByRole("spinbutton", { name: "Spasi sebelum (px)" }).fill("13");
  await page.getByRole("spinbutton", { name: "Spasi sesudah (px)" }).fill("17");
  await page.getByRole("button", { name: "Terapkan" }).click();
  await expect(editor.locator("p").first()).toHaveCSS("margin-block-start", "13px");
  await page.getByRole("button", { name: "Terbitkan", exact: true }).click();
  await expect(page.getByText("Artikel terbit", { exact: true })).toBeVisible();
  await page.goto("/p/" + post.permalink);
  const body = page.locator("[data-article-body]");
  await expect(body).toContainText("Paragraf untuk dikomentari");
  await expect(body.locator("p").first()).toHaveCSS("margin-block-end", "17px");
  await expect(body).not.toContainText("Catatan privat untuk draf");
  await expect(body.locator("[data-comment-id]")).toHaveCount(0);
});

test("Preferences mengubah aturan pengetikan dan bertahan setelah dimuat ulang", async ({ page }) => {
  const post = await create(page, "Preferences editor");
  await page.goto("/admin/posts/" + post.id);
  const toggle = page.getByRole("button", { name: "Preferences", exact: true });
  await toggle.click();
  const modal = page.getByRole("dialog", { name: "Preferences" });
  await modal.getByRole("checkbox", { name: "Use smart quotes" }).check();
  await modal.getByRole("checkbox", { name: "Enable Markdown" }).uncheck();
  await modal.getByRole("tab", { name: "Substitutions" }).click();
  await modal.getByRole("textbox", { name: "Replace", exact: true }).fill("btw");
  await modal.getByRole("textbox", { name: "With", exact: true }).fill("by the way");
  await modal.getByRole("button", { name: "Tambah" }).click();
  await modal.getByRole("button", { name: "Simpan" }).click();
  await page.reload();
  const editor = page.getByRole("textbox", { name: "Isi artikel" });
  await editor.pressSequentially('btw "contoh" :rocket: 1/2 **tebal** Tunggu... teh ');
  await expect(editor).toContainText("by the way “contoh” 🚀 ½ **tebal** Tunggu… teh");
  await editor.press("Enter");
  await editor.pressSequentially("[ ] ");
  await editor.pressSequentially("Tugas");
  const item = editor.locator("li[data-type=taskItem]");
  await expect(item).toContainText("Tugas");
  await page.getByRole("button", { name: "Jarak Baris", exact: true }).click();
  await page.getByRole("button", { name: "Add space after list item", exact: true }).click();
  await expect(item).toHaveCSS("padding-block-end", "8px");
  await page.getByRole("button", { name: "Jarak Baris", exact: true }).click();
  await page.getByRole("button", { name: "Add space after list item", exact: true }).click();
  await expect(item).toHaveCSS("padding-block-end", "0px");
});

test("preset substitusi baru melengkapi Preferences lama tanpa menimpa pilihan pengguna", async ({ page }) => {
  const post = await create(page, "Preset substitusi diperluas");
  await page.addInitScript((key) => {
    if (localStorage.getItem(key)) return;
    localStorage.setItem(key, JSON.stringify({
      capitalize: false, smartQuotes: true, links: true, lists: true, markdown: true, spelling: true,
      smartReply: true, linkDetails: true, emoji: true, automatic: true,
      substitutions: [
        { id: "1/2", replace: "1/2", with: "½", enabled: false },
        { id: "custom-dash", replace: "--", with: "⇥", enabled: true },
        { id: "custom-word", replace: "kb", with: "kabar baik", enabled: true },
        { id: "custom-emoji", replace: ":rocket:", with: "lepas landas", enabled: true },
      ],
    }));
  }, "riko-editor-preferences:" + user);
  await page.goto("/admin/posts/" + post.id);
  const editor = page.getByRole("textbox", { name: "Isi artikel" });
  await expect(editor).toBeEditable();
  await editor.pressSequentially("--- ");
  await expect(editor).toContainText("-");
  await editor.press("Enter");
  await editor.pressSequentially("[x] ");
  await editor.pressSequentially("-- kb 1/2 1/7 <==> <-- << ^| pi '' (warn) :rocket: ");
  await expect(editor).toContainText("✗ ⇥ kabar baik 1/2 ⅐ ⇔ ← « ↑ π ” ⚠️ lepas landas");
  await expect(editor.locator("li")).toHaveCount(0);
});

test("Coret-coretan tetap bisa diedit setelah disimpan dan terbaca di Stats", async ({ page }) => {
  const title = "Coretan " + randomUUID().slice(0, 8);
  const post = await create(page, title);
  await page.goto("/admin/posts/" + post.id);
  await page.getByRole("button", { name: "Coret-coretan / Paint" }).click();
  const paint = page.getByRole("dialog", { name: "Coret-coretan" });
  const canvas = paint.locator("canvas");
  await canvas.focus();
  await canvas.press("Space");
  await canvas.press("Shift+ArrowRight");
  await canvas.press("Shift+ArrowDown");
  await canvas.press("Space");
  await chooseSingleSelect(paint.getByRole("combobox", { name: "Template ukuran kanvas", exact: true }), "480x800");
  await expect(canvas).toHaveAttribute("width", "480");
  await expect(canvas).toHaveAttribute("height", "800");
  await paint.getByRole("button", { name: "Layar penuh", exact: true }).click();
  await expect(paint.getByRole("button", { name: "Keluar layar penuh" })).toBeVisible();
  await paint.getByLabel("Teks alternatif").fill("Garis diagonal hasil coretan");
  await paint.getByRole("button", { name: "Sisipkan ke Artikel" }).click();
  const image = page.getByRole("img", { name: "Garis diagonal hasil coretan" });
  await expect(image).toHaveAttribute("src", /^data:image\/png;base64,/);
  await expect.poll(async () => {
    const saved = await (await page.request.get(prefix + "/" + post.id)).json();
    return JSON.stringify(saved.contentJson);
  }, { timeout: 12_000 }).toContain("sketchData");
  await page.reload();
  await image.hover();
  await page.getByRole("button", { name: "Edit Coretan" }).click();
  await expect(paint.getByLabel("Teks alternatif")).toHaveValue("Garis diagonal hasil coretan");
  await expect(paint.getByRole("button", { name: "Bersihkan Kanvas" })).toBeEnabled();
  await expect(canvas).toHaveAttribute("height", "800");
  await paint.getByRole("button", { name: "Tutup", exact: true }).click();
  await page.goto("/admin/stats");
  const chart = page.getByRole("group", { name: "Tipe grafik" });
  for (const type of ["Line", "Area", "Donut/Pie", "Heatmap", "Bar"]) {
    const tab = chart.getByRole("button", { name: type, exact: true });
    await tab.click();
    await expect(tab).toHaveAttribute("aria-pressed", "true");
  }
  const month = page.getByTestId("stats-month-select");
  await month.press("ArrowDown");
  await expect(month).toHaveAttribute("aria-expanded", "true");
  await month.press("End");
  await expect(page.getByRole("option", { name: "Desember" })).toHaveAttribute("data-highlighted", "");
  await month.press("Escape");
  await expect(month).toHaveAttribute("aria-expanded", "false");
  await chooseSingleSelect(page.getByRole("combobox", { name: "Status Artikel", exact: true }), "draft");
  await expect(page.getByRole("row").filter({ hasText: title })).toContainText("Draf");
  await expect(page.getByRole("link", { name: "Export CSV" })).toHaveAttribute("href", /[?&]status=draft/);
  await chooseSingleSelect(page.getByTestId("stats-metric-select"), "posts");
  await chart.getByRole("button", { name: "Heatmap" }).click();
  const heatmap = page.getByRole("group", { name: /Grafik Heatmap/ });
  const day = new Intl.DateTimeFormat("id-ID", { dateStyle: "long", timeZone: "Asia/Jakarta" }).format(new Date());
  await heatmap.getByRole("button", { name: new RegExp("^" + day + ",") }).click();
  await expect(page.getByRole("button", { name: /Bersihkan periode/ })).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: title })).toBeVisible();
});
