import type { Element, Root, RootContent } from "hast";
import { unified } from "unified";
import rehypeParse from "rehype-parse";
import { toHtml } from "hast-util-to-html";

const inline: Record<string, string> = {
  p: "margin:0 0 16px;line-height:1.6", img: "max-width:100%;height:auto;display:block",
  pre: "margin:0 0 16px;padding:12px;border:1px solid #94a3b8;white-space:pre-wrap",
  code: "font-family:Consolas,monospace", table: "width:100%;border-collapse:collapse",
  td: "padding:6px;border:1px solid #94a3b8", th: "padding:6px;border:1px solid #94a3b8",
  blockquote: "margin:16px 0;padding-left:16px;border-left:3px solid #0284c7",
};
const HTML = unified().use(rehypeParse, { fragment: true });
const element = (tagName: string, properties: Element["properties"], children: Element["children"] = []): Element =>
  ({ type: "element", tagName, properties, children });

function textOf(node: RootContent): string {
  if (node.type === "text") return node.value;
  return node.type === "element" ? node.children.map(textOf).join("") : "";
}

function excerpt(nodes: RootContent[], language: "id" | "en") {
  const blocks = nodes.map(textOf);
  const text = blocks.join("\n");
  const target = Math.ceil(text.trimEnd().length * 0.3);
  if (!target) return { nodes: nodes.slice(0, Math.ceil(nodes.length * 0.3)), truncated: nodes.length > 1 };

  const sentences = new Intl.Segmenter(language, { granularity: "sentence" }).segment(text);
  let boundary = 0;
  for (const { index, segment } of sentences) {
    const end = index + segment.length;
    if (end > target * 1.2) break;
    boundary = end;
  }
  let remaining = boundary >= target * 0.75 ? boundary : target;
  if (remaining === target && !/\s/.test(text[target] ?? "")) {
    const space = text.slice(0, target).search(/\s+\S*$/);
    if (space >= target * 0.65) remaining = space;
  }
  function take<T extends RootContent>(children: T[]): T[] {
    const kept: T[] = [];
    for (const child of children) {
      if (remaining <= 0) break;
      if (child.type === "text") {
        const value = child.value.slice(0, remaining).replace(/[\uD800-\uDBFF]$/, "");
        kept.push({ ...child, value });
        remaining -= child.value.length;
      } else if (child.type === "element") {
        kept.push({ ...child, children: take(child.children) });
      }
    }
    return kept;
  }
  const prefix: RootContent[] = [];
  for (const node of nodes) {
    if (remaining <= 0) break;
    prefix.push(...take([node]));
    remaining -= 1;
  }
  return { nodes: prefix, truncated: true };
}

export function emailBody(safeHtml: string, base: string, language: "id" | "en", cover?: string, dark = false) {
  const tree = HTML.parse(safeHtml) as Root;
  const absolute = (value: unknown) => typeof value === "string" && value ? new URL(value, base).href : undefined;
  const linkStyle = "color:" + (dark ? "#7dd3fc" : "#0369a1") + ";text-decoration:underline";
  const linkText = { type: "text" as const, value: language === "id" ? "Tonton video" : "Watch video" };
  function visit(nodes: RootContent[], inCode = false): Element["children"] {
    return nodes.flatMap((node): Element["children"] => {
      if (node.type === "text") return [node];
      if (node.type !== "element") return [];
      const attrs = node.properties;
      const type = node.tagName;
      if (type === "article-audio") return visit(node.children);
      if (type === "audio") {
        const href = absolute(attrs.src);
        return href ? [element("p", { style: inline.p }, [element("a", { href, style: linkStyle }, [
          { type: "text", value: language === "id" ? "Dengarkan audio" : "Listen to audio" },
        ])])] : [];
      }
      if (type === "iframe" || type === "video") {
        const href = absolute(attrs.src);
        if (!href) return [];
        const youtube = /^https:\/\/www\.youtube-nocookie\.com\/embed\/([\w-]{11})$/.exec(href);
        const thumbnail = absolute(attrs.poster) ?? (youtube ? "https://i.ytimg.com/vi/" + youtube[1] + "/hqdefault.jpg" : absolute(cover) ?? new URL("/email-video-poster.png", base).href);
        return [element("p", { style: inline.p }, [element("a", { href, style: linkStyle }, [
          element("img", { src: thumbnail, alt: "", style: inline.img }), linkText,
        ])])];
      }
      const code = inCode || type === "pre" || type === "code";
      if (code) { delete attrs.style; delete attrs.className; delete attrs.dataLineNumbers; }
      if (type === "img") {
        attrs.src = absolute(attrs.src);
        delete attrs.srcSet;
        delete attrs.loading;
      }
      if (type === "a") { attrs.href = absolute(attrs.href); attrs.style = linkStyle; }
      if (inline[type]) attrs.style = (attrs.style ? String(attrs.style) + ";" : "") + inline[type];
      if (type === "details") return [element("div", {}, visit(node.children, code))];
      if (type === "summary") return [element("p", {}, visit(node.children, code))];
      return [element(type, attrs, visit(node.children, code))];
    });
  }
  const cut = excerpt(tree.children, language);
  const children = visit(cut.nodes);
  if (cut.truncated) children.push(element("p", { style: `margin:0;color:${dark ? "#a7b8cd" : "#475569"}` }, [
    { type: "text", value: "…" },
  ]));
  children.push(element("p", { style: "margin:20px 0 0" }, [
    element("a", { href: base, style: "display:inline-block;border-radius:8px;background:#0369a1;color:#fff;padding:10px 16px;font-weight:bold;text-decoration:none" }, [
      { type: "text", value: language === "id" ? "Baca Selengkapnya di Web →" : "Read the full article on the web →" },
    ]),
  ]));
  return toHtml({ type: "root", children });
}
