import { posix } from "node:path";
import type { JSONContent } from "@tiptap/core";
import type { Element, Root, RootContent } from "hast";
import { parse as parseCSV } from "csv-parse/sync";
import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import remarkRehype from "remark-rehype";
import rehypeParse from "rehype-parse";
import { isScalar, parseDocument } from "yaml";
import { headingSixLevel } from "../../editor/extensions";
import { normalizeEmbed } from "../../lib/embeds";
import { slugify } from "../../lib/slugs";

const Markdown = unified().use(remarkParse).use(remarkGfm).use(remarkRehype, { allowDangerousHtml: true });
const HTML = unified().use(rehypeParse, { fragment: true });

export type NotionAsset = { id: string; kind: "image" | "video" | "file"; url: string };
export type NotionPage = {
  file: string; title: string; tags: string[]; category?: string; publishedAt?: Date;
  build: (context: { pages: ReadonlyMap<string, string>; assets: ReadonlyMap<string, NotionAsset>;
    warn: (message: string, line?: number) => void; failed: (file: string, message: string) => void }) => JSONContent;
};

export const cleanNotionTitle = (file: string) => posix.basename(file).replace(/\.(?:md|markdown|html?)$/i, "")
  .replace(/(?: |%20)[0-9a-f]{32}$/i, "").trim();
const textNode = (text: string, marks?: JSONContent["marks"]): JSONContent => ({ type: "text", text, ...(marks?.length ? { marks } : {}) });
const paragraph = (content: JSONContent[] = []): JSONContent => ({ type: "paragraph", content });
const children = (part: RootContent): RootContent[] => part.type === "element" ? part.children : [];
const isElement = (part: RootContent): part is Element => part.type === "element";
const tag = (part: RootContent, name: string) => part.type === "element" && part.tagName === name;
const text = (part: RootContent): string => part.type === "text" ? part.value : children(part).map(text).join("");
const find = (part: RootContent, match: (item: Element) => boolean): Element | undefined =>
  isElement(part) && match(part) ? part : children(part).map((child) => find(child, match)).find(Boolean);
const prop = (node: Element, key: string) => String(node.properties[key] ?? "");
const cls = (el: Element, name: string) => prop(el, "className").split(",").some((value) => value === name);
const headingTag = /^h[1-6]$/;
const metadataKeys = /^(?:tags|category|select|created(?: time)?|date|status)$/i;
const droppedTags = new Set(["script", "style", "head", "meta", "link", "template", "noscript"]);

export function parseNotionCsv(source: string): Record<string, string>[] {
  return parseCSV(source, { columns: true, bom: true, skip_empty_lines: true, relax_column_count: true, max_record_size: 100_000 });
}

function parseDate(value?: string) {
  if (!value) return;
  const isoDate = /^(\d{4}-\d\d-\d\d)$/.test(value) ? value + "T00:00:00+07:00" : value;
  const timestamp = new Date(isoDate);
  return Number.isNaN(+timestamp) ? undefined : timestamp;
}

function relative(origin: string, value: string) {
  if (!value || /^(?:[a-z][a-z\d+.-]*:|\/|#)/i.test(value)) return;
  try {
    const [raw, hash] = value.split("#", 2);
    const file = posix.normalize(posix.join(posix.dirname(origin), decodeURIComponent(raw.split("?")[0])));
    if (file === ".." || file.startsWith("../")) return;
    return { file, fragment: hash ? "#" + slugify(decodeURIComponent(hash)) : "" };
  } catch { return; }
}

const parsedFragment = (source: string) => (HTML.parse(source) as Root).children;
function parseMarkdown(source: string, metadata: Record<string, string>) {
  const lines = source.replace(/^\uFEFF/, "").split(/\r?\n/);
  // Notion writes properties immediately after the optional page heading.
  let properties = true;
  for (let index = 0; index < lines.length && properties; index++) {
    const value = lines[index].trim();
    const match = /^([^:]+):\s*(.*)$/.exec(value);
    if (match && metadataKeys.test(match[1])) {
      metadata[match[1].toLowerCase()] = match[2];
      lines[index] = "";
    } else if (value && !/^#\s+/.test(value)) properties = false;
  }
  return (Markdown.runSync(Markdown.parse(lines.join("\n"))) as Root).children;
}

function propertyTable(table: Element, metadata: Record<string, string>) {
  function scan(node: RootContent) {
    if (tag(node, "tr")) {
      const cells = children(node).filter(isElement);
      if (cells.length >= 2 && metadataKeys.test(text(cells[0]).trim())) {
        metadata[text(cells[0]).trim().toLowerCase()] = text(cells[1]).trim();
      }
      return;
    }
    children(node).forEach(scan);
  }
  scan(table);
}

const markTypes: Record<string, string> = { strong: "bold", b: "bold", em: "italic", i: "italic", u: "underline",
  s: "strike", del: "strike", code: "code", sub: "subscript", sup: "superscript" };
const inlineTags = new Set(["span", "a", ...Object.keys(markTypes), "br", "label", "small", "img"]);

export function readNotionPage(file: string, source: string, csv: Record<string, string> = {}): NotionPage {
  const metadata = Object.fromEntries(Object.entries(csv).map(([key, val]) => [key.toLowerCase().trim(), val]));
  const title = cleanNotionTitle(file) || "Artikel Notion";
  const parsed = /\.html?$/i.test(file) ? parsedFragment(source) : parseMarkdown(source, metadata);
  for (const node of parsed) {
    const table = find(node, (el) => el.tagName === "table" && cls(el, "properties"));
    if (table) propertyTable(table, metadata);
  }
  const tags = [...new Set((metadata.tags ?? "").split(/[,;]+/).map((part) => part.trim()).filter(Boolean))]
    .filter((label) => !!slugify(label)).slice(0, 10).map((part) => part.slice(0, 60));
  return {
    file, title: title.slice(0, 255), tags,
    category: metadata.category || metadata.select, publishedAt: parseDate(metadata.date || metadata.created || metadata["created time"]),
    build: buildDocument(file, parsed, title),
  };
}

export function readMarkdownPage(file: string, source: string, preserveHeading = false): NotionPage {
  const value = source.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const frontmatter = /^---[ \t]*\n([\s\S]*?)^(?:---|\.\.\.)[ \t]*(?:\n|$)/m.exec(value);
  let title: string | undefined;
  let invalidFrontmatter = false;
  if (frontmatter?.index === 0) {
    const yaml = parseDocument(frontmatter[1]);
    const field = yaml.get("title", true);
    if (yaml.errors.length) invalidFrontmatter = true;
    else if (isScalar(field) && typeof field.value === "string") title = field.value.trim();
  }
  const markdown = frontmatter?.index === 0 ? value.slice(frontmatter[0].length) : value;
  const parsed = (Markdown.runSync(Markdown.parse(markdown)) as Root).children;
  const heading = parsed.find((node) => tag(node, "h1"));
  const headingTitle = heading && text(heading).trim();
  const content = !preserveHeading && headingTitle && (!title || title === headingTitle) ? parsed.filter((node) => node !== heading) : parsed;
  const build = buildDocument(file, content);
  return {
    file, title: Array.from(title || headingTitle || file.replace(/\.(?:md|markdown|txt)$/i, "").trim() || "Artikel Markdown").slice(0, 255).join(""),
    tags: [],
    build(context) {
      if (invalidFrontmatter) context.warn("Frontmatter YAML tidak dapat dibaca.");
      return build(context);
    },
  };
}

function buildDocument(file: string, parsed: RootContent[], notionTitle?: string): NotionPage["build"] {
  return (context) => {
    function rewrite(href: string) {
      const ref = relative(file, href);
      if (!ref) return /^(?:https?:\/\/|mailto:|#)/i.test(href) ? href : undefined;
      const permalink = context.pages.get(ref.file);
      if (permalink) return "/p/" + permalink + ref.fragment;
      const asset = context.assets.get(ref.file);
      if (asset) return asset.url;
      context.warn("Tautan relatif tidak ditemukan: " + ref.file);
    }
    function assetNode(el: Element): JSONContent | undefined {
      const fileLink = prop(el, el.tagName === "a" ? "href" : "src") ||
        (find(el, (node) => node.tagName === "source" && !!prop(node, "src"))?.properties.src as string | undefined);
      if (!fileLink) return;
      const ref = relative(file, fileLink);
      const asset = ref && context.assets.get(ref.file);
      if (!asset) {
        const embed = normalizeEmbed(fileLink);
        if (embed && el.tagName !== "img") return { type: "onlineEmbed", attrs: { src: embed, caption: prop(el, "title") || undefined } };
        context.failed(ref?.file ?? fileLink, "Aset tidak tersedia.");
        return;
      }
      if (asset.kind === "image") return { type: "resizableImage", attrs: { mediaId: asset.id, alt: prop(el, "alt") } };
      if (asset.kind === "video") return { type: "localVideo", attrs: { mediaId: asset.id } };
      return paragraph([textNode(text(el) || posix.basename(ref.file), [{ type: "link", attrs: { href: asset.url } }])]);
    }
    function inline(parts: RootContent[], marks: JSONContent["marks"] = []): JSONContent[] {
      return parts.flatMap((node): JSONContent[] => {
        if (node.type === "text") return node.value ? [textNode(node.value, marks)] : [];
        if (!isElement(node) || droppedTags.has(node.tagName)) return [];
        if (node.tagName === "br") return [{ type: "hardBreak" }];
        if (node.tagName === "a") {
          const href = rewrite(prop(node, "href"));
          return inline(node.children, href ? [...marks, { type: "link", attrs: { href } }] : marks);
        }
        const mark = markTypes[node.tagName];
        // ProseMirror gives inline code an exclusive mark set.
        return inline(node.children, mark === "code" ? [{ type: "code" }] : mark && !marks.some((item) => item.type === "code") ? [...marks, { type: mark }] : marks);
      });
    }
    function mixed(nodes: RootContent[]) {
      const result: JSONContent[] = [];
      let segment: RootContent[] = [];
      const flush = () => {
        const content = inline(segment);
        if (content.some((node) => node.type !== "text" || node.text?.trim())) result.push(paragraph(content));
        segment = [];
      };
      for (const node of nodes) {
        const contained = isElement(node) && node.tagName === "a" && find(node, (el) => el.tagName === "img");
        const media = contained || (isElement(node) && ["img", "video", "iframe"].includes(node.tagName) && node);
        if (!media) { segment.push(node); continue; }
        flush();
        const asset = assetNode(media);
        if (asset) result.push(asset);
      }
      flush();
      return result;
    }
    function anyBlocks(parts: RootContent[]): JSONContent[] {
      const result: JSONContent[] = [];
      let segment: RootContent[] = [];
      const flush = () => { result.push(...mixed(segment)); segment = []; };
      for (const part of parts) {
        if (part.type === "text" || (isElement(part) && inlineTags.has(part.tagName))) segment.push(part);
        else {
          flush();
          if (isElement(part)) result.push(...block(part));
          else if ((part as {type: string}).type === "raw") result.push(...anyBlocks(parsedFragment((part as unknown as {value: string}).value)));
        }
      }
      flush();
      return result;
    }
    function block(node: Element): JSONContent[] {
      const line = node.position?.start.line;
      const name = node.tagName;
      const direct = node.children.filter(isElement);
      const tagName = name;
      if (droppedTags.has(name) || name === "header" || cls(node, "properties") || cls(node, "page-title")) return [];
      if (["column-list", "column", "equation", "synced-block", "database"].some((className) => cls(node, className))) {
        context.warn("Blok Notion diubah menjadi teks.", line);
        return text(node).trim() ? [paragraph([textNode(text(node).trim())])] : [];
      }
      if (headingTag.test(name)) return [{ type: "heading", attrs: { level: Math.min(notionTitle === undefined ? headingSixLevel : 6, +name[1] + 1) }, content: inline(node.children) }];
      if (name === "p") return mixed(node.children);
      if (name === "hr") return [{ type: "horizontalRule" }];
      if (name === "blockquote") {
        const contents = anyBlocks(node.children);
        return [{ type: "blockquote", content: contents.length ? contents : [paragraph()] }];
      }
      if (name === "pre") {
        const value = text(node).replace(/\n$/, "");
        const code = direct.find((el) => el.tagName === "code");
        const language = code && /(?:^|,)(?:language-|lang-)([\w+-]+)/.exec(prop(code, "className"))?.[1];
        return [{ type: "codeBlock", attrs: { language }, content: value ? [textNode(value)] : [] }];
      }
      if (name === "ul" || name === "ol") {
        if (cls(node, "toggle")) return anyBlocks(direct.flatMap((li) => li.children));
        const tasks = cls(node, "to-do-list") || cls(node, "contains-task-list");
        const items = direct.filter((el) => el.tagName === "li").map((li) => {
          const checkbox = find(li, (el) => el.tagName === "input" && prop(el, "type") === "checkbox");
          const contents = anyBlocks(li.children.filter((child) => !tag(child, "input")));
          if (contents[0]?.type !== "paragraph") contents.unshift(paragraph());
          return { type: tasks ? "taskItem" : "listItem", ...(tasks && { attrs: { checked: checkbox?.properties.checked === true ||
            !!find(li, (el) => cls(el, "checkbox-on")) } }), content: contents };
        });
        if (!items.length) return [];
        return [{ type: tasks ? "taskList" : name === "ol" ? "orderedList" : "bulletList",
          ...(name === "ol" && { attrs: { start: Number(node.properties.start ?? 1) } }), content: items }];
      }
      if (name === "details") {
        const summary = direct.find((el) => el.tagName === "summary");
        const body = anyBlocks(node.children.filter((el) => el !== summary));
        return [{ type: "details", attrs: { open: node.properties.open === true }, content: [
          { type: "detailsSummary", content: summary ? inline(summary.children) : [textNode("Ringkasan")] },
          { type: "detailsContent", content: body.length ? body : [paragraph()] },
        ] }];
      }
      if (name === "table") {
        const rows = direct.flatMap((el) => el.tagName === "tr" ? [el] : el.children.filter(isElement).filter((tr) => tr.tagName === "tr"));
        const table = rows.map((row) => ({
          type: "tableRow", content: row.children.filter(isElement).filter((cell) => ["td", "th"].includes(cell.tagName)).map((cell) => {
            const body = anyBlocks(cell.children);
            return { type: cell.tagName === "th" ? "tableHeader" : "tableCell",
              attrs: { colspan: cell.properties.colSpan, rowspan: cell.properties.rowSpan },
              content: body.length ? body : [paragraph()] };
          }),
        })).filter((row) => row.content.length);
        return table.length ? [{ type: "table", content: table }] : [];
      }
      if (cls(node, "callout") || name === "aside") {
        const icon = direct.find((el) => cls(el, "icon"));
        const contents = anyBlocks(node.children.filter((item) => item !== icon));
        return [{ type: "callout", attrs: { tone: "info", emoji: icon ? text(icon).trim().slice(0, 16) : "" },
          content: contents.length ? contents : [paragraph()] }];
      }
      if (name === "figure") {
        const caption = direct.find((part) => part.tagName === "figcaption")?.children.map(text).join("");
        const element = find(node, (candidate) => ["img", "video", "iframe"].includes(candidate.tagName));
        if (element) {
          const asset = assetNode(element);
          if (asset && caption && ["resizableImage", "onlineEmbed"].includes(asset.type ?? "")) asset.attrs = { ...asset.attrs, caption };
          return asset ? [asset] : [];
        }
        const anchor = find(node, (candidate) => candidate.tagName === "a");
        if (anchor) {
          const href = prop(anchor, "href");
          const embed = normalizeEmbed(href);
          if (embed && (cls(node, "embed") || cls(node, "video"))) return [{ type: "onlineEmbed", attrs: { src: embed, caption } }];
          if (/\.(?:mp4|webm|pdf)(?:[?#]|$)/i.test(href)) {
            const asset = assetNode(anchor);
            if (asset) return [asset];
          }
        }
        return anyBlocks(node.children);
      }
      if (["img", "video", "iframe"].includes(name)) {
        const asset = assetNode(node);
        if (asset) return [asset];
        return name === "iframe" && /^https:\/\//i.test(prop(node, "src"))
          ? [paragraph([textNode(prop(node, "src"), [{ type: "link", attrs: { href: prop(node, "src") } }])])] : [];
      }
      if (!["article", "main", "section", "div", "body", "html", "figcaption"].includes(tagName)) {
        context.warn("Blok " + tagName + " diubah menjadi teks.", line);
      }
      return anyBlocks(node.children);
    }
    const content = anyBlocks(parsed);
    // Notion repeats the filename title as the first Markdown heading.
    if (content[0]?.type === "heading" && content[0].content?.map((node) => node.text).join("") === notionTitle) content.shift();
    return { type: "doc", content: content.length ? content : [paragraph()] };
  };
}
