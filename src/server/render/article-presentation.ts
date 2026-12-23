import { stripEmDash } from "../../lib/display-text";
import type { Element, Root, RootContent, Text } from "hast";
import { toHtml } from "hast-util-to-html";
import rehypeParse from "rehype-parse";
import { unified } from "unified";
import { headingSlug } from "../../lib/slugs";
import { readingImageSizes } from "../../lib/media-path";
import { parseYouTube, youtubePlayerUrl, youtubeWatchUrl } from "../../lib/embeds";
import { youtubeTitle } from "./youtube-title";

const parser = unified().use(rehypeParse, { fragment: true });
const heading = /^h[2-6]$/;
const marker = /^[ \t]*\[!([^\]\s]+)\]/u;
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

function openingText(node: RootContent | undefined): Text | undefined {
  if (node?.type === "text") return node;
  if (node?.type === "element" && ["span", "strong", "em", "u", "s", "sub", "sup", "mark"].includes(node.tagName)) {
    return openingText(node.children[0]);
  }
}

function applyCallout(node: Element, locale: "id" | "en") {
  const first = node.children.find((child) => child.type !== "text" || child.value.trim());
  if (first?.type !== "element" || first.tagName !== "p") return;
  const start = openingText(first.children[0]);
  if (!start) return;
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

const isElement = (node: RootContent): node is Element => node.type === "element";
const iframe = (node: RootContent): node is Element => isElement(node) && node.tagName === "iframe";

function youtubeFacade(video: NonNullable<ReturnType<typeof parseYouTube>>, title: string, locale: "id" | "en") {
  const en = locale === "en";
  const src = new URL(youtubePlayerUrl(video));
  src.searchParams.set("autoplay", "1");
  src.searchParams.set("rel", "0");
  src.searchParams.set("playsinline", "1");
  return element("article-youtube", { dataTestid: "youtube-embed", dataPlayer: src.href, dataTitle: title }, [
    element("div", { className: ["youtube-stage", "aspect-video"] }, [
      element("button", { type: "button", ariaLabel: (en ? "Play video: " : "Putar video: ") + title, dataTestid: "youtube-play-button" }, [
        element("img", { src: `https://i.ytimg.com/vi/${video.id}/maxresdefault.jpg`, alt: title, width: 1280, height: 720,
          loading: "lazy", decoding: "async", referrerPolicy: "no-referrer" }),
        element("svg", { className: ["youtube-play-icon"], viewBox: "0 0 68 48", ariaHidden: "true", focusable: "false" }, [
          element("rect", { width: 68, height: 48, rx: "13" }),
          element("path", { d: "M27 14v20l18-10Z" }),
        ]),
        element("span", { className: ["youtube-title"], ariaHidden: "true" }, [
          element("span", { className: ["youtube-badge"] }, [text("YouTube")]),
          element("span", {}, [text(title)]),
        ]),
      ]),
    ]),
    element("a", { className: ["youtube-watch-link"], href: youtubeWatchUrl(video), target: "_blank", rel: ["noopener", "noreferrer"] }, [
      text(en ? "Watch on YouTube ↗" : "Tonton di YouTube ↗"),
    ]),
  ]);
}

type PresentationOptions = {
  deferVimeo?: boolean;
  middle?: { minParagraphs: number; afterParagraph?: number; attributes: ReturnType<typeof import("./article-ads").articleSlot> };
};

export async function presentArticleHtml(sanitizedHtml: string, locale: "id" | "en", { deferVimeo = false, middle }: PresentationOptions = {}) {
  const tree = parser.parse(sanitizedHtml) as Root;
  const targets = new Map<string, string>();
  const ids = new Set<string>();
  const videos: { figure: Element; player: Element; video: NonNullable<ReturnType<typeof parseYouTube>> }[] = [];

  function collect(nodes: RootContent[]) {
    for (const node of nodes) {
      if (node.type !== "element" || node.tagName === "pre" || node.tagName === "code") continue;
      const id = node.properties.id;
      if (heading.test(node.tagName) && typeof id === "string") {
        ids.add(id);
        const stem = headingSlug(textOf(node));
        if (!targets.has(stem)) targets.set(stem, id);
      }
      if (node.tagName === "figure" && "dataEmbed" in node.properties) {
        const player = node.children.find(iframe);
        const src = player?.properties.src;
        if (player && typeof src === "string") {
          const video = parseYouTube(src);
          if (video) videos.push({ figure: node, player, video });
          else if (deferVimeo && src.startsWith("https://player.vimeo.com/video/")) {
            delete player.properties.src;
            player.properties.dataPlayer = src;
            player.properties.hidden = true;
          }
        }
      }
      collect(node.children);
    }
  }

  function wikilinks(value: string): Element["children"] {
    const nodes: Element["children"] = [];
    let cursor = 0;
    for (const match of value.matchAll(wiki)) {
      const label = match[1].trim();
      const slug = headingSlug(label);
      const id = ids.has(label) ? label : targets.get(slug) ?? (ids.has(slug) ? slug : undefined);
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
      if (node.type !== "element") return [node];
      if (node.tagName === "img") {
        node.properties.alt ??= "";
        node.properties.loading = "lazy";
        node.properties.decoding = "async";
        if (node.properties.srcSet) node.properties.sizes = readingImageSizes;
      }
      if (node.tagName === "a" && String(node.properties.target).toLowerCase() === "_blank") {
        const rel = Array.isArray(node.properties.rel) ? node.properties.rel : [];
        node.properties.rel = [...new Set([...rel, "noopener", "noreferrer"])];
      }
      if (node.tagName === "pre") node.properties.tabIndex = 0;
      if (node.tagName === "pre" && !("dataMath" in node.properties)) {
        const code = node.children.find((part): part is Element => isElement(part) && part.tagName === "code");
        if (code) {
          const language = node.properties.dataLanguage ?? (Array.isArray(code.properties.className)
            ? code.properties.className.find((name) => String(name).startsWith("language-"))?.toString().slice(9)
            : undefined) ?? "text";
          node.properties.translate = "no";
          return [element("div", { className: ["article-code-block"], dataCodeReadOnly: "" }, [
            element("article-code-toolbar", { dataLanguage: language }), node,
          ])];
        }
      }
      if (["pre", "code", "a", "iframe", "textarea"].includes(node.tagName)) return [node];
      if (node.tagName === "blockquote") applyCallout(node, locale);
      node.children = decorate(node.children);
      if ((node.tagName === "h2" || node.tagName === "h3") && typeof node.properties.id === "string") {
        const label = (locale === "en" ? "Copy link to " : "Salin tautan ke ") + textOf(node).trim();
        node.children.push(element("button", {
          className: ["article-heading-copy"], type: "button", dataHeadingCopy: "", ariaLabel: label, title: label,
        }, [element("span", { ariaHidden: "true" }, [text("#")])]));
      }
      if (node.tagName === "table") return [element("div", { className: ["article-table-scroll"], tabIndex: 0,
        role: "region", ariaLabel: locale === "en" ? "Scrollable table" : "Tabel yang dapat digulir" }, [node])];
      return [node];
    });
  }

  collect(tree.children);
  tree.children = decorate(tree.children);
  if (middle) {
    const paragraphs = tree.children.filter(node => isElement(node) && node.tagName === "p" && textOf(node).trim());
    const after = middle.afterParagraph ?? Math.ceil(paragraphs.length / 2);
    const anchor = paragraphs[after - 1];
    if (anchor && paragraphs.length >= Math.max(4, middle.minParagraphs) && after < paragraphs.length) {
      const { style, ...attributes } = middle.attributes;
      tree.children.splice(tree.children.indexOf(anchor) + 1, 0, element("div", {
        ...attributes, style: Object.entries(style).map(([key, value]) => key + ":" + value).join(";"),
      }));
    }
  }
  const titles = new Map<string, ReturnType<typeof youtubeTitle>>();
  await Promise.all(videos.map(async ({ figure, player, video }) => {
    let remoteTitle = titles.get(video.id);
    if (!remoteTitle) {
      remoteTitle = youtubeTitle(video.id);
      titles.set(video.id, remoteTitle);
    }
    const caption = figure.children.find((child) => isElement(child) && child.tagName === "figcaption");
    const title = await remoteTitle || (caption && textOf(caption).trim()) || (locale === "en" ? "YouTube video" : "Video YouTube");
    figure.children[figure.children.indexOf(player)] = youtubeFacade(video, title, locale);
  }));
  function cleanText(nodes: RootContent[]) {
    for (const node of nodes) {
      if (node.type === "text") node.value = stripEmDash(node.value);
      if (node.type === "element" && !["pre", "code", "script", "style", "textarea"].includes(node.tagName)) cleanText(node.children);
    }
  }
  cleanText(tree.children);
  return toHtml(tree);
}
