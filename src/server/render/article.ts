import { slugify } from "../../lib/slugs";
import type { JSONContent } from "@tiptap/core";
import type { Node as ProseNode } from "@tiptap/pm/model";
import { renderToHTMLString } from "@tiptap/static-renderer/pm/html-string";
import { codeLanguage } from "../../lib/code-language";
import { highlightedCode } from "../../lib/code-highlight";
import { articleExtensions } from "../../editor/extensions";
import { mediaUrl } from "../../lib/media-path";
import { articleSchema, normalizeArticle } from "./normalize";
import { sanitizeArticle } from "./sanitize";

export type RenderAsset = {
  id: string;
  storagePath: string;
  variants: unknown;
  posterPath: string | null;
  width: number | null;
  height: number | null;
};

const escapeHTML = (value: string) => value.replace(/[&<>"']/g, (character) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]!);

function responsiveSources(asset: RenderAsset) {
  if (!asset.width || !asset.variants || typeof asset.variants !== "object") return;
  const sources = Object.entries(asset.variants).flatMap(([variant, path]) => {
    const url = ["480", "960", "1600"].includes(variant) && Number(variant) < asset.width! &&
      typeof path === "string" && mediaUrl(path);
    return url ? [url + " " + variant + "w"] : [];
  });
  const original = mediaUrl(asset.storagePath);
  if (sources.length && original) return [...sources, original + " " + asset.width + "w"].join(", ");
}

async function highlight(node: ProseNode) {
  const { language, filename, lineNumbers, highlightLines, wrapCode } = node.attrs;
  const html = await highlightedCode(node.textContent, language ?? "text", highlightLines ?? "", lineNumbers);
  const attributes = [
    'data-language="' + escapeHTML(language ?? "text") + '"',
    wrapCode && 'data-wrap-code="true"',
    highlightLines && 'data-highlight-lines="' + escapeHTML(highlightLines) + '"',
  ].filter(Boolean).join(" ");
  const pre = html.replace("<pre ", "<pre " + attributes + " ");
  if (!filename) return pre;
  return '<figure data-filename="' + escapeHTML(filename) + '"><figcaption>' +
    escapeHTML(filename) + "</figcaption>" + pre + "</figure>";
}

export function withLegacyCodeLanguages(html: string, content: JSONContent) {
  const languages: string[] = [];
  function visit(node: JSONContent) {
    if (node.type === "codeBlock") languages.push(codeLanguage(node.attrs?.language) ?? "text");
    else for (const child of node.content ?? []) visit(child);
  }
  visit(content);
  let index = 0;
  return html.replace(/<pre\b[^>]*>/g, (tag) => {
    if (tag.includes("data-math")) return tag;
    const language = languages[index++];
    return language && !tag.includes("data-language=") ? '<pre data-language="' + escapeHTML(language) + '"' + tag.slice(4) : tag;
  });
}

export async function renderArticle(
  source: JSONContent, assets: ReadonlyMap<string, RenderAsset> = new Map(), description?: string | null,
) {
  const normalized = normalizeArticle(source);
  const used = new Set<string>();
  const toc: { level: number; id: string; text: string }[] = [];
  const excerpt: string[] = [];
  const prose: string[] = [];
  let beforeBreak = true;
  let images = 0;

  function build(node: JSONContent): JSONContent {
    const attrs = { ...node.attrs };
    const children = node.content?.map(build);
    if (node.type === "heading") {
      const text = articleSchema.nodeFromJSON(node).textContent.trim();
      const stem = slugify(text).slice(0, 80) || "bagian";
      let id = stem;
      for (let index = 2; used.has(id); index++) id = stem + "-" + index;
      used.add(id);
      attrs.id = id;
      toc.push({ level: Number(attrs.level), id, text });
    }
    if (node.type === "resizableImage" || node.type === "localVideo" || node.type === "audioPlayer" || node.type === "pdfDocument") {
      const asset = assets.get(attrs.mediaId);
      if (asset) {
        attrs.src = mediaUrl(asset.storagePath);
        if (node.type === "resizableImage") {
          attrs.srcset = responsiveSources(asset);
          attrs.pixelWidth = asset.width;
          attrs.pixelHeight = asset.height;
        } else if (node.type === "localVideo") {
          const poster = assets.get(attrs.posterId)?.storagePath ?? asset.posterPath;
          if (poster) attrs.poster = mediaUrl(poster);
        }
      }
      if (node.type === "resizableImage") images++;
    }
    return { ...node, attrs, content: children };
  }

  const rendered = articleSchema.nodeFromJSON(build(normalized.content));
  rendered.descendants((node) => {
    if (node.type.name === "jumpBreak") beforeBreak = false;
    if (node.isTextblock) {
      prose.push(node.textContent);
      if (beforeBreak) excerpt.push(node.textContent);
      return false;
    }
  });
  const blocks: ProseNode[] = [];
  rendered.descendants((node) => { if (node.type.name === "codeBlock") blocks.push(node); });
  const highlighted = new Map<ProseNode, string>();
  for (const block of blocks) highlighted.set(block, await highlight(block));
  const text = prose.join(" ").replace(/\s+/g, " ").trim();
  const wordCount = text ? text.split(" ").length : 0;
  const footnotes: string[] = [];
  const html = renderToHTMLString({
    content: rendered, extensions: articleExtensions,
    options: { markMapping: { editorCommentAnchor: ({ children }) => (Array.isArray(children) ? children.join("") : children ?? "") }, nodeMapping: {
      codeBlock: ({ node }) => highlighted.get(node) ?? "",
      editorComment: () => "",
      footnote: ({ node }) => {
        const number = footnotes.length + 1;
        footnotes.push(`<li id="footnote:${number}">${escapeHTML(node.attrs.text)} <a href="#footnote-ref:${number}">↩</a></li>`);
        return `<sup id="footnote-ref:${number}"><a href="#footnote:${number}">${number}</a></sup>`;
      },
    } },
  });
  return {
    contentJson: normalized.content,
    contentHtml: sanitizeArticle(html + (footnotes.length ? `<ol>${footnotes.join("")}</ol>` : "")),
    toc, excerpt: normalized.breaks ? excerpt.join(" ").replace(/\s+/g, " ").trim() : description?.trim() || Array.from(text).slice(0, 160).join(""),
    wordCount, readingMinutes: Math.max(1, Math.ceil(wordCount / 200 + images / 6)),
  };
}
