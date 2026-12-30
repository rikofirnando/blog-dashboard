import { chooseSingleSelect } from "../support/single-select";
import { socials } from "../../src/lib/site-social";
import { randomUUID } from "node:crypto";
import { gzipSync } from "node:zlib";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { eq, inArray, like } from "drizzle-orm";
import { closePool, getDb } from "../../src/db/client";
import { authRateLimits, categories, permissions, posts, publicSubmissions, sessions, siteSettings, userPermissions, users } from "../../src/db/schema";
import { permissionCatalog } from "../../src/lib/permissions";
import { digest, newToken } from "../../src/server/auth/crypto";

const database = process.env.TEST_DATABASE_URL;
const origin = "http://127.0.0.1:3100";
const headers = { Origin: origin };
let user: string;
let category: string;
const id = randomUUID().slice(0, 8);
const title = "Kompas otomatisasi " + id;
const permalink = "kompas-" + id;
function paragraph(text: string) { return { type: "paragraph", content: [{ type: "text", text }] }; }

test.skip(!database, "Memerlukan database tes yang sudah dimigrasi");
test.describe.configure({ timeout: 90_000 });
test.beforeAll(async () => {
  process.env.DATABASE_URL = database;
  const db = getDb();
  await db.insert(permissions).values(permissionCatalog.map(([code, description]) => ({ code, description }))).onConflictDoNothing();
  [{ id: user }] = await db.insert(users).values({ name: "Redaksi", email: randomUUID() + "@example.com" }).returning();
  await db.insert(userPermissions).values(["post:create", "post:publish", "post:delete", "post:update:own", "comment:moderate"]
    .map((permission) => ({ permission, userId: user })));
  [{ id: category }] = await db.insert(categories).values({ name: "Uji publik", slug: "fase6-" + id }).returning();
});
test.afterAll(async () => {
  if (!database) return;
  if (user) {
    await getDb().delete(posts).where(eq(posts.authorId, user));
    await getDb().delete(users).where(eq(users.id, user));
  }
  if (category) await getDb().delete(categories).where(eq(categories.id, category));
  await closePool();
});

test("publikasi, pencarian, SEO, aksesibilitas, komentar, dan invalidasi", async ({ browser, page }) => {
  const admin = await browser.newContext();
  try {
    const token = newToken();
    await getDb().insert(sessions).values({ id: digest(token), userId: user, expiresAt: new Date(Date.now() + 3600_000) });
    await admin.addCookies([{ name: "__Host-riko-session", value: token, domain: "127.0.0.1", path: "/", secure: true, httpOnly: true }]);
    const profile = await admin.request.patch(origin + "/api/auth/profile", { headers,
      data: { action: "update", name: "Redaksi", bio: "Catatan tentang otomasi.", linkedin: "https://www.linkedin.com/in/redaksi" },
    });
    expect(profile.status()).toBe(200);
    const heading = (text: string) => ({ type: "heading", attrs: { level: 2 }, content: [{ type: "text", text }] });
    const create = await admin.request.post(origin + "/api/admin/posts", { headers, data: { title, permalink, categoryId: category, isFeatured: true,
      contentJson: { type: "doc", content: [paragraph("Panduan kompas otomatisasi untuk pembaca."),
        heading("Awal"), paragraph("Langkah awal"), heading("Contoh"), paragraph("Langkah kedua"), heading("Terakhir")] } } });
    expect(create.status(), await create.text()).toBe(201);
    const post = await create.json();
    const path = origin + "/api/admin/posts/" + post.id;
    expect((await page.request.get("/p/" + permalink)).status()).toBe(404);
    expect((await admin.request.post(path + "/publish", { headers, data: { version: post.version } })).status()).toBe(200);
    await expect.poll(async () => (await page.request.get("/p/" + permalink)).status(), { timeout: 20_000 }).toBe(200);
    await page.goto("/");
    await expect(page.getByRole("region", { name: "Postingan Terbaru" }).getByRole("link", { name: title, exact: true })).toBeVisible();
    const serious = async () => (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze())
      .violations.filter((violation) => ["critical", "serious"].includes(violation.impact ?? ""));
    expect(await serious()).toEqual([]);

    const cover = page.getByRole("region", { name: "Postingan Terbaru" }).getByRole("link", { name: "Buka artikel: " + title });
    await expect(cover).toHaveAttribute("href", "/p/" + permalink);
    await page.goto("/search?q=" + encodeURIComponent("otomatisasi " + id));
    await expect(page.getByRole("link", { name: title, exact: true })).toBeVisible();
    await page.goto("/search?q=" + encodeURIComponent("kompa otomatisasi " + id));
    await expect(page.getByRole("link", { name: title, exact: true })).toBeVisible();
    const feed = await page.request.get("/rss.xml");
    expect(await feed.text()).toContain(permalink);
    expect((await page.request.get("/og/" + permalink + ".png")).headers()["content-type"]).toContain("image/png");
    const cors = await page.request.get("/api/public/posts?limit=3&lang=id", {
      headers: { Origin: "https://learnwithriko.my.id" },
    });
    expect(cors.headers()["access-control-allow-origin"]).toBe("https://learnwithriko.my.id");
    expect((await cors.json()).data.map((row: { permalink: string }) => row.permalink)).toContain(permalink);

    await page.route("https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit", (route) => route.fulfill({
      contentType: "application/javascript",
      body: 'window.turnstile={ready:f=>f(),render:(_,o)=>{window.refreshToken=()=>o.callback("playwright-fixture-response");window.refreshToken();return "widget"},remove:()=>{},reset:()=>window.refreshToken()}',
    }));
    await page.goto("/p/" + permalink);
    await expect(page).toHaveTitle(title);
    const assets = await page.locator("script[src]").evaluateAll((nodes) => nodes.map((node) => node.getAttribute("src")!));
    expect(assets.length).toBeGreaterThan(0);
    let gzipBytes = 0;
    for (const asset of new Set(assets)) {
      expect(asset).not.toContain("/_next/");
      gzipBytes += gzipSync(await (await page.request.get(asset)).body()).length;
    }
    expect(gzipBytes).toBeLessThan(100_000);
    await expect(page.getByRole("navigation", { name: "Daftar isi" })).toBeVisible();
    await expect(page.locator("[data-article-presentation] header time")).toBeVisible();
    const sharing = page.getByRole("navigation", { name: "Bagikan artikel", exact: true });
    await expect(sharing).toHaveCount(2);
    await expect(sharing.first().getByRole("button")).toHaveCount(8);
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
    await sharing.first().getByRole("button", { name: "Threads" }).click();
    const share = page.getByRole("dialog", { name: "Threads" });
    await expect(share.getByRole("link", { name: "Bagikan sebagai Postingan" })).toHaveAttribute("href", /threads\.com\/intent\/post/);
    await share.getByRole("button", { name: "Bagikan sebagai Story" }).click();
    await expect(share.getByRole("img", { name: "Pratinjau Story artikel" })).toBeVisible();
    await expect(share.getByRole("link", { name: "Bagikan sebagai Postingan" })).toBeHidden();
    await expect(share.getByRole("link", { name: "Unduh gambar" })).toHaveAttribute("href", /^data:image\/png;base64,/);
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(origin + "/p/" + permalink);
    await page.keyboard.press("Escape");
    await expect(share).toBeHidden();
    await page.getByRole("link", { name: "Redaksi", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Redaksi", exact: true })).toBeVisible();
    await expect(page.getByText("Catatan tentang otomasi.")).toBeVisible();
    await expect(page.getByRole("link", { name: "LinkedIn", exact: true })).toHaveAttribute("href", "https://www.linkedin.com/in/redaksi");
    await expect(page.getByRole("link", { name: title, exact: true })).toBeVisible();
    await page.goto("/p/" + permalink);
    await expect(page.locator('meta[property="og:type"]')).toHaveAttribute("content", "article");
    expect(await serious()).toEqual([]);
    await expect(page.locator("[data-comment-form]")).toBeHidden();
    async function openComment() {
      const ready = page.waitForResponse((response) => response.url().includes("challenge=1") && response.ok());
      await page.getByRole("button", { name: "Tulis Komentar" }).click();
      await ready;
    }
    await openComment();
    await page.getByRole("button", { name: "Tulis Komentar" }).click();
    await expect(page.locator("[data-comment-form]")).toBeHidden();
    await openComment();
    await expect(page.getByLabel("Website")).toHaveCount(0);
    await page.getByLabel("Email", { exact: true }).fill("pembaca-" + id + "@example.com");
    await page.getByRole("textbox", { name: "Komentar", exact: true }).fill("Komentar anonim dari browser.");
    await expect(page.locator("[data-comment-counter]")).toHaveText(/^29 \/ /);
    await page.waitForTimeout(3100);
    await page.getByRole("button", { name: "Kirim Komentar" }).click();
    await expect(page.getByText("Komentar Anda menunggu persetujuan.")).toBeVisible();
    await expect(page.getByText("Komentar anonim dari browser.")).toHaveCount(0);

    await page.evaluate(() => sessionStorage.removeItem("riko-comment-retry"));
    await page.reload();
    await openComment();
    await page.getByRole("checkbox", { name: "Kirim sebagai Anonim" }).check();
    await expect(page.getByLabel("Nama", { exact: true })).toBeDisabled();
    await page.getByLabel("Email", { exact: true }).fill("spam-" + id + "@example.com");
    await page.getByRole("textbox", { name: "Komentar", exact: true }).fill("Buka situs slot gacor sekarang.");
    await page.waitForTimeout(3100);
    await page.getByRole("button", { name: "Kirim Komentar" }).click();
    await expect(page.getByText("Filter menolak komentar Anda.", { exact: false })).toBeVisible();
    await page.getByRole("button", { name: "Batal", exact: true }).click();
    await expect(page.locator("[data-comment-form]")).toBeHidden();

    const moderation = await admin.newPage();
    await moderation.goto(origin + "/admin/comments");
    const commentsTable = moderation.getByRole("table");
    await expect(commentsTable.getByText("Anonim", { exact: true })).toBeVisible();
    const commentActions = commentsTable.getByRole("row").filter({ hasText: "Komentar anonim dari browser." })
      .getByRole("group", { name: "Aksi komentar" });
    await expect(commentActions.getByRole("button")).toHaveCount(5);
    await expect(commentActions.getByRole("button", { name: "Setujui komentar" })).toBeEnabled();
    await expect(commentActions.getByRole("button", { name: "Balas Komentar" })).toBeDisabled();
    await moderation.getByRole("checkbox", { name: "Select All" }).check();
    const bulk = moderation.getByRole("group", { name: "Aksi massal" });
    await bulk.getByRole("button", { name: "Setujui", exact: true }).click();
    await expect(commentsTable.getByText("Komentar anonim dari browser.")).toHaveCount(0);
    await moderation.getByRole("tab", { name: "Disetujui", exact: true }).click();
    await moderation.getByRole("checkbox", { name: "Select All" }).check();
    await bulk.getByRole("button", { name: "Hapus terpilih", exact: true }).click();
    await moderation.getByRole("dialog").getByRole("button", { name: "Batal", exact: true }).click();

    await expect(commentActions.getByRole("button", { name: "Setujui komentar" })).toBeDisabled();
    await expect(commentActions.getByRole("button", { name: "Sembunyikan komentar" })).toBeEnabled();
    await commentActions.getByRole("button", { name: "Balas Komentar", exact: true }).click();
    await moderation.getByLabel("Balasan penulis").fill("Terima kasih dari redaksi.");
    await moderation.getByRole("button", { name: "Balas", exact: true }).click();
    await expect(commentsTable.getByText("Terima kasih dari redaksi.")).toBeVisible();
    await page.reload();
    await expect(page.getByText("Komentar anonim dari browser.")).toBeVisible();
    await expect(page.getByText("@Anonim", { exact: true })).toBeVisible();
    const reaction = page.getByRole("button", { name: "Suka", exact: true }).first();
    await reaction.click();
    await expect(page.getByRole("button", { name: "Suka · 1", exact: true })).toHaveAttribute("aria-pressed", "true");
    await page.reload();
    await expect(page.getByRole("button", { name: "Suka · 1", exact: true })).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Balas", exact: true }).first().click();
    await expect(page.locator(".comment-branches").getByPlaceholder("Balas komentar...")).toBeVisible();
    await page.getByRole("button", { name: "Batal", exact: true }).click();
    await page.getByRole("button", { name: "Ganti tema" }).click();
    expect(await serious()).toEqual([]);

    await moderation.goto("/admin/notifications");
    const notification = moderation.getByRole("link").filter({ hasText: "Komentar anonim dari browser." });
    const target = (await notification.getAttribute("href"))!;
    await notification.click();
    await expect(moderation).toHaveURL(origin + target);
    const focused = moderation.locator(":focus").filter({ hasText: "Komentar anonim dari browser." });
    await expect(focused).toHaveCount(1);
    const publicLink = focused.getByRole("link", { name: title });
    await expect(publicLink).toHaveAttribute("target", "_blank");
    await expect(publicLink).toHaveAttribute("href", "/p/" + permalink + "#komentar");
    await moderation.goto("/admin/notifications");
    await expect(moderation.getByRole("listitem").filter({ hasText: "Komentar anonim dari browser." })).toContainText("Sudah dibaca");

    const changed = await admin.request.patch(path, { headers, data: { version: post.version + 1, permalink: permalink + "-baru" } });
    expect(changed.status(), await changed.text()).toBe(200);
    await expect.poll(async () => {
      const redirect = await page.request.get("/p/" + permalink, { maxRedirects: 0 });
      return { status: redirect.status(), location: redirect.headers().location };
    }, { timeout: 20_000 }).toEqual({ status: 301, location: "/p/" + permalink + "-baru" });
    expect((await page.request.get("/p/" + permalink + "-baru")).status()).toBe(200);
    expect((await admin.request.delete(path, { headers })).status()).toBe(204);
    await expect.poll(async () => (await page.request.get("/p/" + permalink + "-baru")).status(), { timeout: 20_000 }).toBe(404);
  } finally { await admin.close(); }
});

test("daftar bahasa Inggris mempunyai metadata bahasa dan fokus awal", async ({ page }) => {
  const handles = ["english-listing-" + id, "hidden-listing-" + id];
  try {
    await getDb().insert(posts).values(handles.map((permalink, index) => ({ permalink, title: permalink, authorId: user, language: "en",
      status: index ? "draft" : "published", publishedAt: new Date(), contentHtml: "<p>English</p>", contentJson: { type: "doc" } })));
    await page.goto("/lang/en");
    await expect(page.getByRole("heading", { name: "Articles in English" })).toBeVisible();
    await expect(page.getByRole("link", { name: handles[0], exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: handles[1], exact: true })).toHaveCount(0);
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
  } finally { await getDb().delete(posts).where(inArray(posts.permalink, handles)); }
});

test("beranda, kategori, dan arsip memakai kartu yang sama serta pagination 12 artikel", async ({ page }) => {
  const slug = "arsip-uji-" + id;
  const [group] = await getDb().insert(categories).values({ name: "Kategori Arsip", slug }).returning();
  const [emptyGroup] = await getDb().insert(categories).values({ name: "Kategori Draf", slug: slug + "-draf" }).returning();
  try {
    await getDb().insert(posts).values([...Array.from({ length: 14 }, (_, index) => ({
      permalink: slug + "-" + index, title: "Arsip " + index, authorId: user, categoryId: group.id,
      status: "published" as const, publishedAt: new Date(Date.now() - (index + 1) * 60_000),
      isFeatured: index === 13, readingMinutes: 5, contentHtml: "<p>Contoh</p>", contentJson: { type: "doc" },
    })), {
      permalink: slug + "-draf", title: "Arsip Draf", authorId: user, categoryId: emptyGroup.id,
      status: "draft", publishedAt: new Date(), isFeatured: false, readingMinutes: 5,
      contentHtml: "<p>Draf</p>", contentJson: { type: "doc" },
    }]);
    const revalidation = await page.request.post("/api/internal/revalidate", {
      headers: { Authorization: "Bearer test-only-public-revalidation-secret" },
      data: { paths: ["/", "/articles", "/category/" + slug] },
    });
    expect(revalidation.status()).toBe(204);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");
    const latest = page.getByRole("region", { name: "Postingan Terbaru", exact: true });
    const categoryPanel = page.getByRole("region", { name: "Kategori Arsip", exact: true });
    await expect(latest.locator("article")).toHaveCount(12);
    await expect(categoryPanel.locator("article")).toHaveCount(3);
    await expect(page.getByRole("region", { name: "Unggulan", exact: true }).getByRole("link", { name: "Arsip 13", exact: true })).toBeVisible();
    await expect(latest.getByRole("link", { name: "Arsip 13", exact: true })).toHaveCount(0);
    await expect(latest.locator(".public-cover-pattern").first()).toBeVisible();
    await expect(latest.locator("article").first().getByText("5 menit baca", { exact: true })).toHaveCount(1);
    await expect(page.getByTestId("home-articles-search").getByRole("searchbox")).toBeVisible();
    const navigation = page.getByRole("navigation", { name: "Navigasi utama" });
    const header = await page.locator("header").first().boundingBox();
    const nav = await navigation.boundingBox();
    expect(Math.abs((header!.x + header!.width / 2) - (nav!.x + nav!.width / 2))).toBeLessThan(2);
    await navigation.getByText("Kategori", { exact: true }).click();
    await expect(navigation.getByRole("link", { name: "Kategori Arsip" })).toBeVisible();
    await expect(navigation.getByRole("link", { name: "Kategori Draf" })).toHaveCount(0);

    await categoryPanel.getByRole("link", { name: "Lihat Semua" }).click();
    await expect(page).toHaveURL("/category/" + slug);
    await expect(page.locator("main article")).toHaveCount(12);
    const pages = page.getByRole("navigation", { name: "Halaman artikel" });
    await expect(pages.locator('[aria-current="page"]')).toHaveText("1");
    await expect(pages).toHaveCSS("justify-content", "center");
    await pages.getByRole("link", { name: "Halaman berikutnya" }).click();
    await expect(page).toHaveURL("/category/" + slug + "?page=2");
    await expect(page.locator("main article")).toHaveCount(2);
    await expect(pages.locator('[aria-current="page"]')).toHaveText("2");
    await page.goto("/search?q=Arsip");
    await expect(page.locator("main article")).toHaveCount(12);
    await expect(page.locator("main article h2 mark").first()).toHaveText("Arsip");
    await expect(pages).toHaveCSS("justify-content", "center");
    await pages.getByRole("link", { name: "Halaman berikutnya" }).click();
    await expect(page).toHaveURL("/search?q=Arsip&page=2");
    await expect(page.locator("main article")).toHaveCount(2);

    await page.getByRole("button", { name: "Ganti tema" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await navigation.getByRole("link", { name: "Artikel", exact: true }).click();
    await expect(page).toHaveURL("/articles");
    await expect(page.locator("main article")).toHaveCount(12);
    expect((await page.request.get("/articles?page=99")).status()).toBe(404);
    await page.setViewportSize({ width: 360, height: 700 });
    await page.goto("/");
    await expect(latest).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
    const search = page.getByRole("searchbox", { name: "Kata kunci artikel" });
    await expect(search).toBeVisible();
    await search.fill("Arsip");
    await search.press("Enter");
    await expect(page).toHaveURL("/search?q=Arsip");
  } finally {
    await getDb().delete(posts).where(inArray(posts.categoryId, [group.id, emptyGroup.id]));
    await getDb().delete(categories).where(inArray(categories.id, [group.id, emptyGroup.id]));
  }
});

test("Daftar Isi menggulir item aktif dan pilihan Bahasa Indonesia memulihkan halaman", async ({ page }) => {
  const toc = Array.from({ length: 24 }, (_, index) => ({ id: "langkah-" + (index + 1), text: "Langkah " + (index + 1), level: 2 }));
  const longPermalink = "daftar-isi-" + id;
  await getDb().insert(posts).values({
    permalink: longPermalink, title: "Artikel dengan daftar isi panjang", authorId: user, status: "published",
    publishedAt: new Date(), toc, contentJson: { type: "doc" }, commentMode: "disallow_hide",
    contentHtml: toc.map((item) => `<h2 id="${item.id}">${item.text}</h2>` + "<p>Isi langkah.</p>".repeat(8)).join(""),
  });
  try {
    await page.setViewportSize({ width: 1280, height: 640 });
    await page.goto("/p/" + longPermalink);
    const index = page.getByRole("navigation", { name: "Daftar isi" });
    await expect(index.locator("a").first()).toHaveCSS("font-size", "12.5px");
    await expect(index.locator("a").first()).toHaveCSS("text-decoration-line", "none");
    expect(await index.evaluate((node) => node.clientHeight)).toBeLessThanOrEqual(320);
    const header = page.locator("[data-public-header]");
    await expect(header).toHaveCSS("position", "sticky");
    await expect(header).toHaveCSS("backdrop-filter", "blur(16px) saturate(1.45)");
    await page.locator("#langkah-19").evaluate((heading) => heading.scrollIntoView());
    await expect(index.locator('[aria-current="location"]')).toHaveText("Langkah 19");
    expect(await index.evaluate((node) => node.scrollTop)).toBeGreaterThan(0);
    expect((await header.boundingBox())!.y).toBe(16);
    const top = page.getByRole("button", { name: "Kembali ke atas" });
    await expect(top).toBeVisible();
    await top.click();
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
    await expect(top).toBeHidden();
    await page.locator("#langkah-19").evaluate((heading) => heading.scrollIntoView());
    await expect(index.locator('[aria-current="location"]')).toHaveText("Langkah 19");
    await expect(index.getByRole("link", { name: "Langkah 19", exact: true })).toBeInViewport();
    await index.getByRole("link", { name: "Langkah 18", exact: true }).click();
    await expect(page).toHaveURL(/#langkah-18$/);
    await expect(index.locator('[aria-current="location"]')).toHaveText("Langkah 18");
    await page.locator("#langkah-1").evaluate((heading) => heading.scrollIntoView());
    await expect(index.locator('[aria-current="location"]')).toHaveText("Langkah 1");
    await expect.poll(() => index.evaluate((node) => node.scrollTop)).toBe(0);

    await page.route("https://cdn.gtranslate.net/widgets/latest/dropdown.js", (route) => route.fulfill({
      contentType: "text/javascript", body: `
        const heading = document.querySelector("h1"), original = heading.textContent;
        const select = document.createElement("select");
        select.add(new Option("Bahasa Indonesia", "id|id"));
        select.add(new Option("Français", "id|fr"));
        select.add(new Option("Español", "id|es"));
        document.querySelector("[data-translate-picker]").append(select);
        window.__GT = { translator: { translate(source, target) {
          heading.textContent = source === target ? original : "Article traduit";
        } } };
        select.onchange = () => {
          localStorage.setItem("__GT_TRANSLATE_LANGS", JSON.stringify({srcLang:"id", tgtLang:"fr"}));
          window.__GT.translator.translate(...select.value.split("|"));
        };
      `,
    }));
    const trigger = page.getByTestId("public-language-trigger");
    const original = page.getByTestId("public-language-id-button");
    await trigger.click();
    const french = page.getByTestId("public-language-fr-button");
    await expect(french).toBeVisible();
    await expect(page.getByTestId("public-language-es-button")).toBeVisible();
    await expect(page.getByRole("combobox", { name: "Pilih bahasa" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Bahasa Indonesia" })).toHaveCount(1);
    await french.click();
    await expect(page.getByRole("heading", { name: "Article traduit" })).toBeVisible();
    await trigger.press("ArrowDown");
    await expect(original).toBeFocused();
    await original.press("Enter");
    await expect(trigger).toBeFocused();
    await expect(page.getByRole("heading", { name: "Artikel dengan daftar isi panjang" })).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem("__GT_TRANSLATE_LANGS"))).toBeNull();
    await page.evaluate(() => { document.cookie = "googtrans=/id/fr; Path=/"; });
    await trigger.click();
    await Promise.all([page.waitForEvent("domcontentloaded"), original.click()]);
    expect(await page.evaluate(() => document.cookie)).not.toContain("googtrans=");
    await expect(page.getByRole("heading", { name: "Artikel dengan daftar isi panjang" })).toBeVisible();
  } finally { await getDb().delete(posts).where(eq(posts.permalink, longPermalink)); }
});

test("Tentang menampilkan profil pembuat dan tautan dari Pengaturan", async ({ browser, page }, testInfo) => {
  test.setTimeout(90_000);
  const db = getDb();
  const [previous] = await db.select().from(siteSettings).where(eq(siteSettings.key, "site.profile"));
  const [creator] = await db.insert(users).values({
    name: "Pembuat Blog Uji", bio: "Bio pembuat untuk uji tampilan.", email: randomUUID() + "@example.com",
    avatarUrl: "https://images.example.test/profile.png", isSuperAdmin: true, totpEnabled: true, createdAt: new Date(0),
  }).returning();
  const admin = await browser.newContext();
  try {
    const token = newToken();
    await db.insert(sessions).values({ id: digest(token), userId: creator.id, expiresAt: new Date(Date.now() + 3600_000) });
    await admin.addCookies([{ name: "__Host-riko-session", value: token, domain: "127.0.0.1", path: "/", secure: true, httpOnly: true }]);
    const settings = await admin.newPage();
    await settings.goto("/admin/settings");
    const profileCard = settings.getByRole("heading", { name: "Tautan profil" }).locator("..");
    const profileInputs = profileCard.locator("input");
    await expect(profileInputs).toHaveCount(9);
    for (const theme of ["light", "dark"]) {
      await settings.setViewportSize({ width: 1280, height: 720 });
      const root = settings.locator("html");
      if (await root.getAttribute("data-theme") !== theme) {
        await settings.getByRole("button", { name: "Ganti tema" }).click();
      }
      await expect(root).toHaveAttribute("data-theme", theme);
      for (const [width, height] of [[1280, 720], [1920, 1080], [390, 844]]) {
        await settings.setViewportSize({ width, height });
        for (const input of await profileInputs.all()) {
          const layout = await input.evaluate(element => {
            const rect = element.getBoundingClientRect();
            const column = element.closest("label")!.getBoundingClientRect();
            const icon = element.parentElement!.querySelector("svg")!.getBoundingClientRect();
            return {
              border: parseFloat(getComputedStyle(element).borderLeftWidth),
              height: rect.height,
              widthDelta: Math.abs(rect.width - column.width),
              centerDelta: Math.abs(rect.top + rect.height / 2 - icon.top - icon.height / 2),
            };
          });
          expect(layout.border).toBeGreaterThanOrEqual(1);
          expect(layout.height).toBe(40);
          expect(layout.widthDelta).toBeLessThanOrEqual(2);
          expect(layout.centerDelta).toBeLessThanOrEqual(2);
        }
        await profileCard.evaluate(card => card.scrollIntoView({ block: "start" }));
        await settings.screenshot({ path: testInfo.outputPath(`profile-links-${theme}-${width}x${height}.png`) });
      }
    }

    await settings.getByLabel("Tentang blog ini", { exact: true }).fill("Tutorial pengembangan perangkat lunak dan catatan self-hosting.");
    const names = ["LinkedIn", "GitHub", "X", "Instagram", "Threads", "YouTube", "Telegram", "Website"];
    for (const name of names) await settings.getByLabel(name, { exact: true }).fill("https://profile.example.test/" + name.toLowerCase());
    await settings.getByLabel("Email publik", { exact: true }).fill("blog@example.test");
    const save = settings.getByTestId("settings-changes-save-button");
    await expect(save).toBeInViewport();
    await save.click();
    await expect(settings.getByRole("status")).toHaveText("Pengaturan disimpan.");

    const linkedIn = settings.getByLabel("LinkedIn", { exact: true });
    const updatedLink = "https://profile.example.test/updated-linkedin";
    await linkedIn.fill(updatedLink);
    await expect(save).toBeInViewport();
    await save.click();
    await expect(save).toBeHidden();
    await settings.reload();
    await expect(linkedIn).toHaveValue(updatedLink);
    for (const name of names.slice(1)) {
      await expect(settings.getByLabel(name, { exact: true })).toHaveValue("https://profile.example.test/" + name.toLowerCase());
    }
    await expect(settings.getByLabel("Email publik", { exact: true })).toHaveValue("blog@example.test");
    await expect(settings.getByLabel("Tentang blog ini", { exact: true })).toHaveValue("Tutorial pengembangan perangkat lunak dan catatan self-hosting.");

    await page.route("https://images.example.test/profile.png", (route) => route.fulfill({
      contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"/>',
    }));
    await page.goto("/");
    const header = page.locator("header").first();
    const translate = header.getByLabel("Terjemahkan");
    const theme = header.getByRole("button", { name: "Ganti tema" });
    expect((await translate.boundingBox())!.x).toBeLessThan((await theme.boundingBox())!.x);
    await header.getByRole("link", { name: "Tentang", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Tentang Blog Ini");
    await expect(page.getByText(creator.bio!)).toBeVisible();
    await expect(page.locator('img[src="https://images.example.test/profile.png"]')).toBeVisible();
    await expect(page.getByRole("heading", { name: "Tentang Blog Ini" })).toBeVisible();
    await expect(page.getByText("Tutorial pengembangan perangkat lunak dan catatan self-hosting.")).toBeVisible();
    const profiles = page.getByRole("navigation", { name: "Media sosial" });
    for (const [,name,url] of socials) await expect(profiles.getByRole("link", { name, exact: true })).toHaveAttribute("href", url);
    await expect(page.getByTestId("public-site-footer").getByText("blog@example.test")).toHaveAttribute("href", "mailto:blog@example.test");
    await theme.click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  } finally {
    await admin.close();
    await db.delete(siteSettings).where(eq(siteSettings.key, "site.profile"));
    if (previous) await db.insert(siteSettings).values(previous);
    await db.delete(users).where(eq(users.id, creator.id));
  }
});

test("Komentar berada di bawah bagikan dan sebelum tiga kartu Artikel Terkait", async ({ page }) => {
  const slug = "baca-juga-" + id;
  await getDb().insert(posts).values(Array.from({ length: 5 }, (_, index) => ({
    title: "Topik rekomendasi " + index, permalink: slug + "-" + index, status: "published",
    publishedAt: new Date(Date.now() - (index + 1) * 60_000), authorId: user, categoryId: category,
    contentJson: { type: "doc" }, contentHtml: "<p>Isi artikel.</p>", readingMinutes: 8,
  })));
  await page.goto("/p/" + slug + "-0");
  const related = page.getByRole("region", { name: "Artikel Terkait" });
  await expect(related.locator("article")).toHaveCount(3);
  await expect(related.getByRole("link", { name: "Buka artikel: Topik rekomendasi 1" })).toHaveAttribute("href", "/p/" + slug + "-1");
  await expect(related.getByRole("heading", { name: "Topik rekomendasi 0" })).toHaveCount(0);
  await expect(related.locator("article").first()).toContainText("8 menit baca");
  await expect(related.getByRole("link", { name: "Semua Artikel" })).toHaveAttribute("href", "/articles");
  const reactions = page.getByRole("region", { name: "Selesai membaca? Berikan apresiasi Anda" });
  const like = reactions.getByRole("button", { name: "Suka 0", exact: true });
  await expect(like).toBeEnabled();
  await like.click();
  await expect(reactions.getByRole("button", { name: "Suka 1", exact: true })).toHaveAttribute("aria-pressed", "true");
  await reactions.getByRole("button", { name: "Cinta 0", exact: true }).click();
  await expect(reactions.getByRole("button", { name: "Cinta 1", exact: true })).toHaveAttribute("aria-pressed", "true");
  await reactions.getByRole("button", { name: "Cinta 1", exact: true }).click();
  await expect(reactions.getByRole("button", { name: "Cinta 0", exact: true })).toHaveAttribute("aria-pressed", "false");
  const bottomShare = page.getByRole("navigation", { name: "Bagikan artikel" }).last();
  const comments = (await page.getByRole("region", { name: "Komentar" }).boundingBox())!;
  expect((await bottomShare.boundingBox())!.y).toBeLessThan(comments.y);
  expect(comments.y).toBeLessThan((await related.boundingBox())!.y);
});


test("feedback dan pengajuan iklan membuat tautan notifikasi ke inbox", async ({ page, browser }) => {
  const admin = await browser.newContext();
  const db = getDb();
  const token = newToken();
  const email = `pemasang-${id}@example.test`;
  try {
    await db.insert(userPermissions).values([{ userId: user, permission: "feedback:manage" }, { userId: user, permission: "ads:manage" }]);
    await db.insert(sessions).values({ id: digest(token), userId: user, expiresAt: new Date(Date.now() + 3600_000) });
    await admin.addCookies([{ name: "__Host-riko-session", value: token, domain: "127.0.0.1", path: "/", secure: true, httpOnly: true }]);
    const dashboard = await admin.newPage();
    await page.goto("/");
    const nav = page.getByRole("navigation", { name: "Navigasi utama" });
    await nav.getByRole("link", { name: "Feedback", exact: true }).click();
    await page.getByLabel("Nama", { exact: true }).fill("Pembaca Uji");
    await page.getByLabel("Email", { exact: true }).fill(email);
    await chooseSingleSelect(page.getByRole("combobox", { name: "Kategori Masukan", exact: true }), "Fitur Blog");
    await page.getByLabel("Deskripsi Saran & Masukan").fill("Masukan bagi Blog Dashboard.");
    await page.getByRole("button", { name: "Kirim Feedback" }).click();
    await expect(page.getByText("Terima kasih. Kiriman Anda sudah diterima.")).toBeVisible();
    await expect(page.getByText(/Harap tunggu \d+ detik/)).toBeVisible();
    await dashboard.goto("/admin/notifications");
    await dashboard.getByRole("link", { name: /Feedback baru.*Fitur Blog/ }).click();
    await expect(dashboard).toHaveURL(/\/admin\/feedback\?focus=/);
    await expect(dashboard.getByText("Masukan bagi Blog Dashboard.")).toBeVisible();
    await dashboard.getByRole("button", { name: "Balas via Email" }).click();
    await expect(dashboard.getByRole("dialog")).toBeVisible();
    await dashboard.getByLabel("Pesan").fill("Terima kasih sudah menyampaikan masukan.");
    await dashboard.getByRole("button", { name: "Kirim balasan" }).click();
    await expect(dashboard.getByRole("link", { name: "Buka Email" })).toHaveAttribute("href", /^mailto:/);

    await db.update(authRateLimits).set({ lockedUntil: new Date(0) }).where(like(authRateLimits.key, "submission:%"));
    await page.evaluate(() => localStorage.removeItem("riko-submission-retry"));
    await page.getByTestId("public-site-header").getByRole("link", { name: "Mau Iklan" }).click();
    await page.getByLabel("Nama", { exact: true }).fill("Pengiklan Uji");
    await page.getByLabel("Email", { exact: true }).fill(email);
    await page.getByLabel("No. HP / WhatsApp").fill("081234567890");
    await page.locator("label").filter({ has: page.getByTestId("advertise-right-checkbox") }).click();
    await expect(page.locator("[data-slot-size]")).toHaveText("300 × 250 px / 300 × 600 px");
    await page.getByLabel("Deskripsi", { exact: true }).fill("Panduan jaringan. Tayang satu minggu.");
    await page.getByRole("button", { name: "Kirim Pengajuan" }).click();
    await expect(page.getByText("Terima kasih. Kiriman Anda sudah diterima.")).toBeVisible();
    await dashboard.goto("/admin/notifications");
    await dashboard.getByRole("link", { name: /Pengajuan iklan baru/ }).click();
    await expect(dashboard).toHaveURL(/\/admin\/ads\?focus=/);
    await expect(dashboard.getByRole("heading", { name: "Pengiklan Uji", exact: true })).toBeVisible();
    await dashboard.getByRole("button", { name: "Jadikan Banner" }).click();
    await expect(dashboard.getByRole("dialog").getByLabel("Nama pengiklan")).toHaveValue("Pengiklan Uji");
  } finally {
    await admin.close();
    await db.delete(publicSubmissions).where(eq(publicSubmissions.email, email));
    await db.delete(authRateLimits).where(like(authRateLimits.key, "submission:%"));
  }
});
