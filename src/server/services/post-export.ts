import { ZipArchive } from "archiver";
import { once } from "node:events";
import { existsSync } from "node:fs";
import { Readable } from "node:stream";
import type { Element, ElementContent, Root } from "hast";
import { toHtml } from "hast-util-to-html";
import PDFDocument from "pdfkit";
import rehypeParse from "rehype-parse";
import sharp from "sharp";
import TurndownService from "turndown";
import { unified } from "unified";
import { stringify } from "yaml";
import type { ExportFormat } from "../../lib/export-input";
import { sketchPng } from "../../lib/sketch-input";
import { mediaAssetPattern } from "../../lib/media-path";
import { finalPath, sharpInput } from "../../worker/storage";
import { sanitizeArticle } from "../render/sanitize";
import type { ExportPost } from "./posts";
import { siteUrl } from "./public-blog";

const parser = unified().use(rehypeParse, { fragment: true });
const markdown = new TurndownService({ headingStyle: "atx", codeBlockStyle: "fenced" });
markdown.keep(["table", "details", "video", "iframe", "audio"]);
markdown.keep((node) => ["ARTICLE-AUDIO", "ARTICLE-PDF"].includes(node.nodeName));
markdown.addRule("strikethrough", { filter: ["s", "del"], replacement: (text) => "~~" + text + "~~" });

const cjkRegular = "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc";
const cjkBold = "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc";
const dejavu = "/usr/share/fonts/truetype/dejavu/";
const cjkText = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;
const nonLatin = /[^\u0000-\u00ff–\u{2014}‘’“”•…€]/u;

const mime: Record<ExportFormat, string> = { md: "text/markdown; charset=utf-8", html: "text/html; charset=utf-8", pdf: "application/pdf" };

function normalizeUrls(node: Root | Element) {
  if (node.type === "element") {
    for (const key of ["href", "src", "poster"] as const) {
      const value = node.properties[key];
      if (typeof value === "string" && value.startsWith("/")) node.properties[key] = siteUrl(value);
    }
    const sourceSet = node.properties.srcSet;
    if (typeof sourceSet === "string") {
      node.properties.srcSet = sourceSet.split(",").map((source) => source.trim().replace(/^\/[^\s]+/, (value) => siteUrl(value))).join(", ");
    }
  }
  for (const child of node.children) if (child.type === "element") normalizeUrls(child);
}

function localeDate(post: ExportPost) {
  return new Intl.DateTimeFormat(post.language === "en" ? "en-GB" : "id-ID", {
    dateStyle: "long", timeZone: "Asia/Jakarta",
  }).format(post.publishedAt ?? post.updatedAt);
}

function titleElement(tagName: string, text: string) {
  return toHtml({ type: "element", tagName, properties: {}, children: [{ type: "text", value: text }] });
}

function htmlDocument(post: ExportPost, body: string) {
  return `<!doctype html>
<html lang="${post.language}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="script-src 'none'; object-src 'none'; base-uri 'none'">
${titleElement("title", post.title)}
<style>
:root{color-scheme:light dark} body{font:1rem/1.65 system-ui,sans-serif;margin:2rem auto;max-width:48rem;padding:0 1rem}
h1,h2,h3{line-height:1.2} header{border-bottom:1px solid #8886;padding-bottom:1rem}
img,video,iframe{max-width:100%} img{height:auto} pre,table{display:block;overflow:auto}
pre,th,td,blockquote{padding:.5rem;border:1px solid #8886} a{overflow-wrap:anywhere}
</style>
</head>
<body><article><header>
${titleElement("h1", post.title)}
${titleElement("p", [localeDate(post), post.category].filter(Boolean).join(" · "))}
</header>
${body}
</article></body>
</html>
`;
}

function pdfText(node: ElementContent): string {
  if (node.type === "text") return node.value;
  if (node.type !== "element") return "";
  if (node.tagName === "br") return "\n";
  if (["p", "blockquote", "li", "h2", "h3", "h4", "h5", "h6"].includes(node.tagName)) return node.children.map(pdfText).join("") + "\n";
  if (node.tagName === "tr") return node.children.map(pdfText).join(" | ") + "\n";
  return node.children.map(pdfText).join("");
}

function pdfDocument(post: ExportPost, body: Root) {
  const pdf = new PDFDocument({ size: "A4", margin: 50, info: { Title: post.title } });
  const fonts = {
    regular: ["Helvetica", "DejaVuSans.ttf"],
    bold: ["Helvetica-Bold", "DejaVuSans-Bold.ttf"],
    code: ["Courier", "DejaVuSansMono.ttf"],
  } as const;
  function font(text: string, style: keyof typeof fonts = "regular") {
    if (cjkText.test(text) && existsSync(/* turbopackIgnore: true */ cjkRegular)) {
      const bold = style === "bold" && existsSync(/* turbopackIgnore: true */ cjkBold);
      return pdf.font(bold ? cjkBold : cjkRegular, bold ? "NotoSansCJKjp-Bold" : "NotoSansCJKjp-Regular");
    }
    const [standard, filename] = fonts[style];
    const unicodeFont = dejavu + filename;
    return pdf.font(nonLatin.test(text) && existsSync(/* turbopackIgnore: true */ unicodeFont) ? unicodeFont : standard);
  }
  function links(node: Element) {
    for (const child of node.children) {
      if (child.type !== "element") continue;
      if (child.tagName === "a" && typeof child.properties.href === "string") {
        const url = child.properties.href;
        if (!/^(https?:|mailto:)/i.test(url)) continue;
        const label = pdfText(child).trim() || url;
        font(label).fontSize(9).fillColor("#185480").text(label, { link: url, underline: true }).moveDown(0.35);
      } else links(child);
    }
  }

  async function image(node: Element) {
    const src = String(node.properties.src ?? "");
    const url = URL.parse(src);
    const path = url?.origin === new URL(siteUrl("/")).origin && url.pathname.startsWith("/uploads/") ? url.pathname.slice(9) : "";
    const sketch = sketchPng.safeParse(src).data;
    if (sketch || (path && mediaAssetPattern.test(path))) {
      try {
        const raster = await sharp(sketch ? Buffer.from(sketch.split(",")[1], "base64") : finalPath(path), sharpInput).rotate().resize({ width: 1200, withoutEnlargement: true }).flatten({ background: "#ffffff" }).jpeg().toBuffer();
        // Keep the figure together on the page.
        const { width = 1, height = 1 } = await sharp(raster).metadata();
        const scale = Math.min(1, (pdf.page.width - 100) / width, 340 / height);
        if (pdf.y + height * scale > pdf.page.height - 50) pdf.addPage();
        pdf.image(raster, { width: width * scale }).moveDown(0.6);
        return;
      } catch { /* Fall back to the asset link. */ }
    }
    if (src && !sketch) {
      const label = String(node.properties.alt || src);
      font(label).fontSize(10).fillColor("#185480").text(label, { link: src }).moveDown(0.5);
    }
  }

  function callout(tone: string, value: string) {
    const labels: Record<string, [string, string, string]> = {
      info: ["Info", "#eaf5fc", "#185480"], warning: ["Peringatan", "#fff4da", "#855009"],
      tip: ["Tip", "#e8f5ed", "#246344"], danger: ["Bahaya", "#fcebea", "#9d2929"],
    };
    const [title, background, accent] = labels[tone.toLowerCase()] ?? labels.info;
    const width = pdf.page.width - 100;
    let chunk = "";
    function box(text: string) {
      font(text).fontSize(11);
      const height = pdf.heightOfString(text, { width: width - 28, lineGap: 3 }) + 42;
      if (pdf.y + height > pdf.page.height - 50) pdf.addPage();
      const y = pdf.y;
      pdf.roundedRect(50, y, width, height, 5).fill(background);
      pdf.rect(50, y + 5, 3, height - 10).fill(accent);
      font(title, "bold").fontSize(11).fillColor(accent).text(title, 64, y + 10, { width: width - 28 });
      font(text).fontSize(11).fillColor("#202934").text(text, 64, y + 27, { width: width - 28, lineGap: 3 });
      pdf.x = 50;
      pdf.y = y + height + 10;
    }
    for (const word of value.split(/(\s+|(?<=\S{100})(?=\S))/u)) {
      if (chunk && chunk.length + word.length > 1100) { box(chunk.trim()); chunk = ""; }
      chunk += word;
    }
    box(chunk.trim());
  }

  async function calloutMedia(node: Element) {
    for (const child of node.children) {
      if (child.type !== "element") continue;
      if (["img", "video", "audio", "iframe", "article-pdf", "article-audio"].includes(child.tagName)) await block(child);
      else await calloutMedia(child);
    }
  }

  async function block(node: Root["children"][number], depth = 0): Promise<void> {
    if (node.type !== "element") return;
    const plain = pdfText(node).trim();
    const tag = node.tagName;
    const marker = /^(?:\[!(info|warning|tip|danger)\])(?:\s|$)/i.exec(plain);
    if ((tag === "aside" && "dataCallout" in node.properties) || ((tag === "blockquote" || tag === "p") && marker)) {
      callout(String(node.properties.dataTone ?? marker?.[1] ?? "info"), marker ? plain.slice(marker[0].length) : plain);
      links(node);
      await calloutMedia(node);
      return;
    }
    if (tag === "img") return image(node);
    if (["video", "audio", "iframe"].includes(tag) && node.properties.src) {
      const url = String(node.properties.src);
      const label = String(node.properties.title || url);
      font(label).fontSize(10).fillColor("#185480").text(label, { link: url }).moveDown(0.5);
      return;
    }
    if (["div", "aside", "figure", "details", "article-audio", "article-pdf", "ul", "ol"].includes(tag)) {
      for (const child of node.children) await block(child, depth + Number(tag === "ul" || tag === "ol"));
      return;
    }
    if (tag === "li") {
      const text = node.children.filter((child) => child.type !== "element" || !["ol", "ul"].includes(child.tagName)).map(pdfText).join("").trim();
      if (text) font(text).fontSize(11).fillColor("#202934").text("• " + text, { indent: depth * 10, lineGap: 3 });
      for (const child of node.children) if (child.type === "element" && ["ol", "ul"].includes(child.tagName)) await block(child, depth);
      return;
    }
    const heading = /^h[2-6]$/.test(tag);
    const code = tag === "pre";
    if (plain) {
      font(plain, heading ? "bold" : code ? "code" : "regular").fontSize(heading ? 15 : code ? 9 : 11)
        .fillColor(heading ? "#152d43" : "#202934").text(plain, { lineGap: 4, ...(tag === "a" && node.properties.href ? { link: String(node.properties.href) } : {}) })
        .moveDown(0.65);
    }
    links(node);
    if (tag === "p") for (const child of node.children) if (child.type === "element" && child.tagName === "img") await image(child);
  }

  async function render() {
    font(post.title, "bold").fontSize(24).fillColor("#152d43").text(post.title).moveDown(0.5);
    const metadata = [localeDate(post), post.category].filter(Boolean).join(" · ");
    font(metadata).fontSize(11).fillColor("#465867").text(metadata).moveDown(0.3);
    const byline = (post.language === "en" ? "By: " : "Oleh: ") + (post.author || "Riko Firnando");
    font(byline).fontSize(11).fillColor("#185480").text(byline, { link: "https://learnwithriko.my.id", underline: true }).moveDown(1);
    for (const child of body.children) {
      if (pdf.destroyed) return;
      await block(child);
    }
    pdf.end();
  }
  void render().catch((error: Error) => pdf.destroy(error));
  return pdf;
}

function renderExport(post: ExportPost, format: ExportFormat): string | Readable {
  const body = parser.parse(sanitizeArticle(post.html));
  normalizeUrls(body);
  if (format === "pdf") return pdfDocument(post, body);
  const html = toHtml(body);
  if (format === "html") return htmlDocument(post, html);
  const metadata = stringify({
    title: post.title, date: (post.publishedAt ?? post.updatedAt).toISOString(),
    updated: post.updatedAt.toISOString(), category: post.category, language: post.language,
    permalink: post.permalink, status: post.status,
  });
  return `---
${metadata}---

${markdown.turndown(html)}
`;
}

function exportFilename(post: ExportPost, format: ExportFormat) {
  return (post.permalink.replace(/[^a-z0-9-]/gi, "-") || post.id) + "." + format;
}

function download(body: string | Readable, name: string, type: string) {
  return new Response(typeof body === "string" ? body : Readable.toWeb(body) as unknown as ReadableStream<Uint8Array>, {
    headers: {
      "Content-Type": type, "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
    },
  });
}

export function articleDownload(first: ExportPost, posts: AsyncIterable<ExportPost>, multiple: boolean, format: ExportFormat) {
  if (!multiple) return download(renderExport(first, format), exportFilename(first, format), mime[format]);
  const zip = new ZipArchive({ zlib: { level: 5 } });
  async function writeArchive() {
    const used = new Set<string>();
    for await (const post of posts) {
      if (zip.destroyed) return;
      const candidate = exportFilename(post, format);
      const name = used.has(candidate) ? `${post.id}.${format}` : candidate;
      used.add(name);
      const entry = renderExport(post, format);
      const controller = new AbortController();
      const abort = () => {
        if (typeof entry !== "string") entry.destroy();
        controller.abort();
      };
      zip.once("close", abort);
      try {
        const complete = once(zip, "entry", { signal: controller.signal });
        zip.append(entry, { name });
        await complete;
      } finally {
        zip.off("close", abort);
      }
    }
    await zip.finalize();
  }
  void writeArchive().catch((error: Error) => zip.destroy(error));
  return download(zip, "artikel." + format + ".zip", "application/zip");
}
