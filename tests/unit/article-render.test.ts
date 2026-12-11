import { describe, expect, it, vi } from "vitest";
import { renderArticle } from "../../src/server/render/article";
import { presentArticleHtml } from "../../src/server/render/article-presentation";
import { sanitizeArticle } from "../../src/server/render/sanitize";
import { readMarkdownPage } from "../../src/server/notion/parse";

describe("Renderer artikel", () => {
  it("menghasilkan TOC unik, excerpt dari jump break, dan kode Shiki", async () => {
    const result = await renderArticle({
      type: "doc",
      content: [
        { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Kafé Riko" }] },
        { type: "paragraph", attrs: { textAlign: "center", lineSpacing: "1.5" },
          content: [{ type: "text", text: "Bagian awal.", marks: [
            { type: "bold" }, { type: "textStyle", attrs: { token: "accent" } },
          ] }] },
        { type: "jumpBreak" },
        { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Kafé Riko" }] },
        { type: "codeBlock", attrs: { language: "javascript", filename: "demo.js", lineNumbers: true, highlightLines: "1" },
          content: [{ type: "text", text: "const name = 'Riko';" }] },
      ],
    });

    expect(result.toc.map(({ id }) => id)).toEqual(["kafe-riko", "kafe-riko-2"]);
    expect(result.excerpt).toBe("Kafé Riko Bagian awal.");
    expect(result.wordCount).toBe(10);
    expect(result.readingMinutes).toBe(1);
    expect(result.contentHtml).toContain('id="kafe-riko"');
    expect(result.contentHtml).toContain("text-align:center");
    expect(result.contentHtml).toContain("color:var(--color-accent)");
    expect(result.contentHtml).toContain("demo.js");
    expect(result.contentHtml).toContain("github-dark");
    expect(result.contentHtml).toContain("highlighted");
  });

  it("memblokir kelas elemen dan atribut berbahaya AC-E4", async () => {
    const result = await renderArticle({
      type: "doc", content: [
        { type: "heading", attrs: { level: 1, id: "client-id", onclick: "inert" }, content: [{ type: "text", text: "Judul" }] },
        { type: "script", content: [] },
        { type: "onlineEmbed", attrs: { src: "https://example.invalid/embed/123" } },
        { type: "onlineEmbed", attrs: { src: "https://youtu.be/dQw4w9WgXcQ" } },
        { type: "paragraph", content: [{
          type: "text", text: "Tautan aman",
          marks: [{ type: "link", attrs: { href: "https://example.org", target: "_blank", onchange: "inert" } }],
        }] },
      ],
    });

    expect(result.contentHtml).not.toMatch(/<h1\b|<script\b|\son\w+=|example\.invalid|client-id/i);
    expect(result.contentHtml).toContain("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
    expect(result.contentHtml).toContain("noopener noreferrer");
    expect(sanitizeArticle('<h1>Judul</h1><script></script><p onclick="inert">Teks</p><iframe src="https://example.invalid"></iframe>'))
      .not.toMatch(/<h1\b|<script\b|\son\w+=|<iframe\b/i);
  });

  it("mempertahankan mode checklist, geometri video, dan sumber audio lokal atau HTTPS", async () => {
    const id = "12345678-abcd-4000-8000-123456789abc";
    const result = await renderArticle({ type: "doc", content: [
      { type: "taskList", attrs: { strikeChecked: true }, content: [{ type: "taskItem", attrs: { checked: true },
        content: [{ type: "paragraph", content: [{ type: "text", text: "Selesai" }] }] }] },
      { type: "onlineEmbed", attrs: { src: "https://youtu.be/dQw4w9WgXcQ", width: 61, align: "right" } },
      { type: "onlineEmbed", attrs: { src: "https://assets.example.org/demo.webm", width: 50, align: "center" } },
      { type: "audioPlayer", attrs: { mediaId: id } },
      { type: "audioPlayer", attrs: { src: "https://assets.example.org/podcast?id=3" } },
    ] }, new Map([[id, { id, storagePath: "2026/12/" + id + ".ogg", variants: {}, posterPath: null, width: null, height: null }]]));
    expect(result.contentHtml).toContain('data-strike-checked="true"');
    expect(result.contentHtml).toContain('data-checked="true"');
    expect(result.contentHtml).toContain('data-width="61" style="width:61%" data-align="right"');
    expect(result.contentHtml).toContain('<video src="https://assets.example.org/demo.webm"');
    expect(result.contentHtml).toContain('<article-audio><audio');
    expect(result.contentHtml).toContain('/uploads/2026/12/' + id + '.ogg');
    expect(result.contentHtml).toContain('https://assets.example.org/podcast?id=3');
  });

  it("mempertahankan format menu konteks dan menyimpan komentar khusus editor", async () => {
    const result = await renderArticle({
      type: "doc", content: [
        { type: "heading", attrs: { level: 7 }, content: [{ type: "text", text: "Heading terdalam" }] },
        { type: "paragraph", content: [
          { type: "text", text: "x^2 < y", marks: [{ type: "inlineMath" }, { type: "highlight", attrs: { token: "mark-purple" } }] },
          { type: "footnote", attrs: { text: "Sumber <contoh>" } },
          { type: "editorComment", attrs: { text: "Catatan privat" } },
          { type: "footnote", attrs: { text: "Sumber kedua" } },
        ] },
        { type: "mathBlock", content: [{ type: "text", text: "\\frac{a}{b}\n= c" }] },
      ],
    });

    expect(result.toc[0]?.level).toBe(7);
    expect(result.contentHtml).toContain('data-heading-level="6" aria-level="7"');
    expect(result.contentHtml).toContain("background-color:light-dark(#e9d5ff, #581c87)");
    expect(result.contentHtml).toContain('<code data-math="inline">x^2 &lt; y</code>');
    expect(result.contentHtml).toContain('<pre data-math="block"><code>\\frac{a}{b}\n= c</code></pre>');
    expect(result.contentHtml).toContain('href="#footnote:1"');
    expect(result.contentHtml).toContain('id="footnote:1">Sumber &lt;contoh&gt;');
    expect(result.contentHtml).toContain('href="#footnote-ref:2"');
    expect(JSON.stringify(result.contentJson)).toContain("Catatan privat");
    expect(result.contentHtml).not.toContain("Catatan privat");
  });

  it("menyaring sekaligus merender tipografi lanjutan, arah, indentasi, dan bullet kustom", async () => {
    const result = await renderArticle({
      type: "doc", content: [
        { type: "heading", attrs: { level: 10, direction: "rtl", lineSpacing: "3", indent: 2 },
          content: [{ type: "text", text: "Judul terdalam" }] },
        { type: "paragraph", attrs: { documentStyle: "caption" }, content: [{
          type: "text", text: "Catatan", marks: [
            { type: "textStyle", attrs: { fontFamily: "Lora", color: "#123456" } },
            { type: "highlight", attrs: { color: "#E4CC2A" } },
            { type: "characterBorder" },
            { type: "referenceStyle", attrs: { preset: "footnoteReference" } },
          ],
        }] },
        { type: "bulletList", attrs: { bullet: "◆" }, content: [{ type: "listItem", content: [{ type: "paragraph" }] }] },
      ],
    });
    expect(result.contentHtml).toContain('data-heading-level="9" aria-level="10"');
    expect(result.contentHtml).toContain('dir="rtl"');
    expect(result.contentHtml).toContain("line-height:3");
    expect(result.contentHtml).toContain("margin-inline-start:3rem");
    expect(result.contentHtml).toContain('data-document-style="caption"');
    expect(result.contentHtml).toContain('data-font-family="Lora"');
    expect(result.contentHtml).toMatch(/font-family:(?:&quot;|")Lora(?:&quot;|"), serif/);
    expect(result.contentHtml).toContain("color:#123456");
    expect(result.contentHtml).toContain("background-color:#E4CC2A");
    expect(result.contentHtml).toContain("border:1px solid currentColor");
    expect(result.contentHtml).toContain("vertical-align:super");
    expect(result.contentHtml).toContain('data-bullet="◆"');
    expect(result.contentHtml).toContain("list-style-type:");
  });
});


describe("Presentasi artikel publik", () => {
  it("memakai ID TOC untuk wikilink Unicode, alias, dan heading duplikat", async () => {
    const result = await renderArticle({ type: "doc", content: [
      { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "設定 Kafé" }] },
      { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "設定 Kafé" }] },
      { type: "paragraph", content: [
        { type: "text", text: "[[#設定 Kafé|Konfigurasi]] [[#設定-kafe-2]] [[#Hilang]] " },
        { type: "text", text: "[[#設定 Kafé]]", marks: [{ type: "code" }] },
      ] },
      { type: "codeBlock", content: [{ type: "text", text: "[[#設定 Kafé]]" }] },
    ] });
    const html = await presentArticleHtml(result.contentHtml, "id");
    expect(result.toc.map(({ id }) => id)).toEqual(["設定-kafe", "設定-kafe-2"]);
    for (const { id } of result.toc) expect(html).toContain('href="#' + encodeURIComponent(id) + '"');
    expect(html).toContain("Konfigurasi");
    expect(html).toContain("[[#Hilang]]");
    expect(html).toContain("<code>[[#設定 Kafé]]</code>");
    expect(html.match(/class="article-wikilink"/g)).toHaveLength(2);
    expect(html).toContain("[[#設定 Kafé]]</span>");
    expect(html).toContain('data-code-read-only=""');
    expect(html).toContain('data-heading-copy=""');
  });

  it("menata callout dan tabel dari HTML yang sudah disanitasi", async () => {
    const html = await presentArticleHtml(sanitizeArticle([
      '<blockquote><p>[!wArNiNg] Perhatikan<br>Isi &amp; petunjuk.</p></blockquote>',
      '<blockquote><p>[!custom]</p><p>Catatan tambahan.</p></blockquote>',
      '<blockquote><p><code>[!tip]</code></p></blockquote>',
      '<table><tr><th>Kolom</th><td>Data</td></tr></table>',
    ].join("")), "en");
    expect(html).toContain('data-article-callout="warning"');
    expect(html).toContain('data-article-callout="note"');
    expect(html).toContain("<strong>Perhatikan</strong>");
    expect(html).toContain("<strong>Note</strong>");
    expect(html).toContain("<code>[!tip]</code>");
    expect(html).toContain('class="article-table-scroll"');
    expect(html).not.toContain("[!wArNiNg]");
  });

  it("merender judul opsional dan isi callout Markdown lewat JSON TipTap", async () => {
    const page = readMarkdownPage("callout.md", [
      "> [!IMPORTANT] **Baca dulu**", "> Ini isi callout.",
      "", "> [!tipe.baru]", "> Isi catatan.", "", "> `[!Tip]`",
      "", "```text", "> [!warning]", "```",
    ].join("\n"));
    const source = page.build({ pages: new Map(), assets: new Map(), warn: vi.fn(), failed: vi.fn() });
    const { contentHtml } = await renderArticle(source);
    const html = await presentArticleHtml(contentHtml, "id");
    expect(html).toContain('data-article-callout="important"');
    expect(html).toContain("Baca dulu");
    expect(html).toContain("Ini isi callout.");
    expect(html).toContain('data-article-callout="note"');
    expect(html).toContain("<strong>Catatan</strong>");
    expect(html).toContain("<code>[!Tip]</code>");
    expect(html).toContain("[!warning]");
    expect(html).not.toContain("[!IMPORTANT]");
  });

  it("menyajikan tombol dengan thumbnail sebelum iframe dan mengambil judul sekali per ID", async () => {
    const fetch = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(Response.json({ title: '<Video "Ocean">' }));
    try {
      const entry = { type: "onlineEmbed", attrs: { src: "https://www.youtube.com/shorts/dQw4w9WgXcQ?t=24" } };
      const { contentHtml } = await renderArticle({ type: "doc", content: [entry, entry] });
      const html = await presentArticleHtml(contentHtml, "id");
      expect(fetch).toHaveBeenCalledTimes(1);
      expect(fetch.mock.calls[0][0].toString()).toMatch(/^https:\/\/www\.youtube\.com\/oembed/);
      expect(html).toContain('data-testid="youtube-embed"');
      expect(html).toContain('data-testid="youtube-play-button"');
      expect(html).toContain("maxresdefault.jpg");
      expect(html).toContain('loading="lazy"');
      expect(html).toMatch(/referrerpolicy="no-referrer"/i);
      expect(html).toContain("Putar video: ");
      expect(html).toContain("start=24&#x26;autoplay=1&#x26;rel=0&#x26;playsinline=1");
      expect(html).toContain("Tonton di YouTube ↗");
      expect(html).toContain('&#x3C;Video "Ocean"');
      expect(html).toContain('data-title="<Video &#x22;Ocean&#x22;>"');
      expect(html).not.toContain("<iframe");
    } finally {
      fetch.mockRestore();
    }
  });

  it("menangani judul YouTube yang gagal, dengan caption Markdown atau judul bawaan", async () => {
    const page = readMarkdownPage("video.md", '<figure data-embed><iframe src="https://youtu.be/dQw4w9WgXcQ"></iframe><figcaption>Demo markdown</figcaption></figure>');
    const source = page.build({ pages: new Map(), assets: new Map(), warn: vi.fn(), failed: vi.fn() });
    const fetch = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("timeout"));
    try {
      const { contentHtml } = await renderArticle(source);
      expect(await presentArticleHtml(contentHtml, "id")).toContain('aria-label="Putar video: Demo markdown"');
      const withoutCaption = sanitizeArticle('<figure data-embed><iframe src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"></iframe></figure>');
      expect(await presentArticleHtml(withoutCaption, "id")).toContain('aria-label="Putar video: Video YouTube"');
    } finally {
      fetch.mockRestore();
    }
  });
});
