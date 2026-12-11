import type { Element, Root, RootContent, Text } from "hast";
import { toHtml } from "hast-util-to-html";
import rehypeParse from "rehype-parse";
import { unified } from "unified";
import { headingSlug } from "../../lib/slugs";

const parser = unified().use(rehypeParse, { fragment: true });
const heading = /^h[2-6]$/;
const marker = /^\s*\[!([\w-]+)\]/i;
const wiki = /\[\[#([^\][|\n]+)(?:\|([^\][\n]+))?\]\]/gu;
const callouts = {
  info: ["Info", "Info", "M12 11v5m0-8h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z"],
  note: ["Catatan", "Note", "M4 4h16v16H4zm4 5h8m-8 4h8m-8 4h4"],
  tip: ["Tips", "Tip", "M9 18h6m-5 3h4M8 14a6 6 0 1 1 8 0c-1 1-1 2-1 2H9s0-1-1-2Z"],
  important: ["Penting", "Important", "m12 3 9 9-9 9-9-9 9-9Zm0 5v5m0 3h.01"],
  warning: ["Peringatan", "Warning", "m12 3 10 17H2L12 3Zm0 6v4m0 3h.01"],
  caution: ["Bahaya", "Caution", "M8 3h8l5 5v8l-5 5H8l-5-5V8l5-5Zm4 4v6m0 4h.01"],
} as const;
const hashPath = "M10 3 6 21M18 3l-4 18M4 9h17M3 15h17";

const text = (value: string): Text => ({ type: "text", value });
function element(tagName: string, properties: Element["properties"], children: Element["children"] = []): Element {
  return { type: "element", tagName, properties, children };
}
function icon(path: string) {
  return element("svg", { viewBox: "0 0 24 24", width: 18, height: 18, ariaHidden: "true", focusable: "false", fill: "none",
    stroke: "currentColor", strokeWidth: "1.8", strokeLinecap: "round", strokeLinejoin: "round" }, [element("path", { d: path })]);
}
function textOf(node: RootContent): string {
  if (node.type === "text") return node.value;
  return node.type === "element" ? node.children.map(textOf).join("") : "";
}

function applyCallout(node: Element, locale: "id" | "en") {
  const first = node.children.find((child) => child.type !== "text" || child.value.trim());
  if (first?.type !== "element" || first.tagName !== "p") return;
  const start = first.children[0];
  if (start?.type !== "text") return;
  const match = marker.exec(start.value);
  if (!match) return;
  const key = match[1].toLowerCase();
  const tone = Object.hasOwn(callouts, key) ? key as keyof typeof callouts : "note";
  const [id, en, path] = callouts[tone];
  start.value = start.value.slice(match[0].length).replace(/^[ \t]+/, "");
  const title: Element["children"] = [];
  while (first.children.length) {
    const child = first.children.shift()!;
    if (child.type === "element" && child.tagName === "br") break;
    if (child.type === "text" && child.value.includes("\n")) {
      const lineBreak = child.value.indexOf("\n");
      title.push(text(child.value.slice(0, lineBreak).trimEnd()));
      first.children.unshift(text(child.value.slice(lineBreak + 1)));
      break;
    }
    title.push(child);
  }

  if (!first.children.length) node.children = node.children.filter((child) => child !== first);
  node.tagName = "aside";
  node.properties.dataArticleCallout = tone;
  node.children.unshift(element("div", { className: ["article-callout-title"] }, [
    icon(path), element("strong", {}, title.some((part) => textOf(part).trim()) ? title : [text(locale === "en" ? en : id)]),
  ]));
}

export function presentArticleHtml(sanitizedHtml: string, locale: "id" | "en") {
  // The caller supplies the stored or freshly rendered output of sanitizeArticle.
  const tree = parser.parse(sanitizedHtml) as Root;
  const targets = new Map<string, string>();
  const ids = new Set<string>();

  function collect(nodes: RootContent[]) {
    for (const node of nodes) {
      if (node.type !== "element" || node.tagName === "pre" || node.tagName === "code") continue;
      const id = node.properties.id;
      if (heading.test(node.tagName) && typeof id === "string") {
        ids.add(id);
        const stem = headingSlug(textOf(node));
        if (!targets.has(stem)) targets.set(stem, id);
      }
      collect(node.children);
    }
  }

  function wikilinks(value: string): Element["children"] {
    const nodes: Element["children"] = [];
    let cursor = 0;
    for (const match of value.matchAll(wiki)) {
      const label = match[1].trim();
      const id = ids.has(label) ? label : targets.get(headingSlug(label));
      if (!id) continue;
      nodes.push(text(value.slice(cursor, match.index)), element("a", {
        href: "#" + encodeURIComponent(id), className: ["article-wikilink"],
      }, [icon(hashPath), text(match[2]?.trim() || label)]));
      cursor = match.index + match[0].length;
    }
    nodes.push(text(value.slice(cursor)));
    return nodes;
  }

  function decorate(nodes: RootContent[]): Element["children"] {
    return nodes.flatMap((node): Element["children"] => {
      if (node.type === "text") return wikilinks(node.value);
      if (node.type === "doctype") return [];
      if (node.type !== "element" || ["pre", "code", "a", "iframe", "textarea"].includes(node.tagName)) return [node];
      if (node.tagName === "blockquote") applyCallout(node, locale);
      node.children = decorate(node.children);
      if (node.tagName === "table") return [element("div", { className: ["article-table-scroll"], tabIndex: 0,
        role: "region", ariaLabel: locale === "en" ? "Scrollable table" : "Tabel yang dapat digulir" }, [node])];
      return [node];
    });
  }

  collect(tree.children);
  tree.children = decorate(tree.children);
  return toHtml(tree);
}
