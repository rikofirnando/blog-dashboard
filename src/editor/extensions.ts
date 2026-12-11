import { Extension, Mark, Node, mergeAttributes, textblockTypeInputRule } from "@tiptap/core";
import CodeBlock from "@tiptap/extension-code-block";
import Heading from "@tiptap/extension-heading";
import StarterKit from "@tiptap/starter-kit";
import { Details, DetailsContent, DetailsSummary } from "@tiptap/extension-details";
import { BulletList, TaskItem, TaskList } from "@tiptap/extension-list";
import { TableKit } from "@tiptap/extension-table";
import Subscript from "@tiptap/extension-subscript";
import Superscript from "@tiptap/extension-superscript";
import { codeLanguage } from "../lib/code-language";
import { normalizeEmbed } from "../lib/embeds";
import { pdfLayout, pdfSource } from "../lib/pdf-input";
import { directVideoSource, videoWidth } from "../lib/media-url";
import { checklistStrike, listPreset } from "./list-presets";
import { validBlockSpacing, validLineSpacing } from "./spacing";
import { EditorComment, EditorCommentAnchor, Footnote, InlineMath, MathBlock } from "./annotations";
import {
  blockStyleKey, blockStyles, bulletCss, bulletSymbol, cssColor, directions, fontStack, headingLevels,
  headingSizes, hexColor, indentMargin, inlineCss, referenceStyleKey, referenceStyles, validIndent,
} from "./appearance";

export const colorTokens = ["accent", "ink", "muted", "success", "danger", "warning"] as const;
export const highlightTokens = ["mark-blue", "mark-yellow", "mark-green", "mark-red", "mark-orange", "mark-purple"] as const;
const extraHighlights = {
  "mark-red": "light-dark(#fecaca, #7f1d1d)",
  "mark-orange": "light-dark(#fed7aa, #7c2d12)",
  "mark-purple": "light-dark(#e9d5ff, #581c87)",
};
export function highlightColor(token: typeof highlightTokens[number]) {
  return extraHighlights[token as keyof typeof extraHighlights] ?? "var(--color-" + token + ")";
}
export const fontSizes = ["small", "normal", "large", "xlarge"] as const;
export const alignments = ["left", "center", "right", "justify"] as const;


function colorMark(name: string, tag: string, property: string, tokens: readonly string[]) {
  return Mark.create({
    name,
    addAttributes() {
      return {
        token: {
          default: null,
          parseHTML: (element) => element.getAttribute("data-token") ??
            (name === "highlight" && !element.hasAttribute("data-color") && !cssColor(element.style.getPropertyValue(property)) ? "mark-yellow" : null),
          renderHTML: ({ token, color }) => !hexColor(color) && tokens.includes(token)
            ? { "data-token": token, style: property + ":" + (name === "highlight" ? highlightColor(token) : "var(--color-" + token + ")") } : {},
        },
        color: {
          default: null,
          parseHTML: (element) => element.hasAttribute("data-color") ? hexColor(element.getAttribute("data-color"))
            : element.hasAttribute("data-token") ? null : cssColor(element.style.getPropertyValue(property)),
          renderHTML: ({ color }) => {
            const value = hexColor(color);
            return value ? { "data-color": value, style: property + ":" + value } : {};
          },
        },
      };
    },
    parseHTML: () => [{ tag, getAttrs: (element) => element.hasAttribute("data-token") ||
      element.hasAttribute("data-color") || !!cssColor(element.style.getPropertyValue(property)) ||
      (tag === "mark" && !element.hasAttribute("data-editor-comment")) ? null : false }],
    renderHTML: ({ HTMLAttributes }) => [tag, HTMLAttributes, 0],
  });
}

const FontStyle = colorMark("textStyle", "span", "color", colorTokens).extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      fontFamily: {
        default: null,
        parseHTML: (element) => element.getAttribute("data-font-family"),
        renderHTML: ({ fontFamily }) => {
          const stack = fontStack(fontFamily);
          if (!stack) return {};
          return ["default", "serif", "mono"].includes(fontFamily) ? { "data-font-family": fontFamily }
            : { "data-font-family": fontFamily, style: "font-family:" + stack };
        },
      },
      fontSize: {
        default: null,
        parseHTML: (element) => element.getAttribute("data-font-size"),
        renderHTML: ({ fontSize }) => fontSizes.includes(fontSize) ? { "data-font-size": fontSize } : {},
      },
    };
  },
  parseHTML() {
    return [{ tag: "span[data-font-family], span[data-font-size]" }, ...(this.parent?.() ?? [])];
  },
});

// The JSON levels start at 2 to reserve the page's h1 for the article title.
export const headingSixLevel = 7;
const ArticleHeading = Heading.extend({
  addInputRules() {
    return [textblockTypeInputRule({
      find: /^(#{1,9}) $/, type: this.type, getAttributes: (match) => ({ level: match[1].length + 1 }),
    })];
  },
  parseHTML() {
    return [
      ...headingLevels.slice(5).map((level) => ({ tag: 'h6[data-heading-level="' + (level - 1) + '"]', attrs: { level }, priority: 60 })),
      { tag: "h1", attrs: { level: 2 } }, ...(this.parent?.() ?? []),
    ];
  },
  renderHTML({ node, HTMLAttributes }) {
    const level = node.attrs.level;
    if (headingLevels.includes(level) && level >= headingSixLevel) {
      return ["h6", mergeAttributes(this.options.HTMLAttributes, HTMLAttributes, {
        "data-heading-level": level - 1, "aria-level": level, style: "font-size:" + headingSizes[level - 2],
      }), 0];
    }
    return ["h" + (this.options.levels.includes(level) ? level : this.options.levels[0]),
      mergeAttributes(this.options.HTMLAttributes, HTMLAttributes), 0];
  },
}).configure({ levels: [2, 3, 4, 5, 6] });

function spacingAttributes(prefix: "margin" | "padding") {
  return Object.fromEntries((["Before", "After"] as const).map((side) => {
    const attr = "space" + side;
    const css = prefix + "-block-" + (side === "Before" ? "start" : "end");
    return [attr, {
      default: null,
      parseHTML: (element: HTMLElement) => validBlockSpacing(element.style.getPropertyValue(css).replace(/px$/, "")),
      renderHTML: (attrs: Record<string, unknown>) => {
        const value = validBlockSpacing(attrs[attr]);
        return value === null ? {} : { style: css + ":" + value + "px" };
      },
    }];
  }));
}

const Formatting = Extension.create({
  name: "articleFormatting",
  addGlobalAttributes() {
    return [
      { types: ["listItem", "taskItem"], attributes: spacingAttributes("padding") },
      {
        types: ["paragraph", "heading"],
        attributes: {
          ...spacingAttributes("margin"),
          textAlign: {
            default: null,
            parseHTML: (element) => element.style.textAlign || null,
            renderHTML: ({ textAlign }) => alignments.includes(textAlign) ? { style: "text-align:" + textAlign } : {},
          },
          lineSpacing: {
            default: null,
            parseHTML: (element) => validLineSpacing(element.style.lineHeight),
            renderHTML: ({ lineSpacing }) => validLineSpacing(lineSpacing)
              ? { style: "line-height:" + lineSpacing } : {},
          },
          direction: {
            default: null,
            parseHTML: (element) => element.getAttribute("dir"),
            renderHTML: ({ direction }) => directions.includes(direction) ? { dir: direction } : {},
          },
          indent: {
            default: 0,
            parseHTML: (element) => validIndent(Number(element.getAttribute("data-indent"))),
            renderHTML: ({ indent }) => validIndent(indent) ? {
              "data-indent": indent, style: "margin-inline-start:" + indentMargin(indent),
            } : {},
          },
        },
      },
      {
        types: ["paragraph", "blockquote"],
        attributes: {
          documentStyle: {
            default: null,
            parseHTML: (element) => blockStyleKey(element.getAttribute("data-document-style")),
            renderHTML: ({ documentStyle }) => {
              const style = blockStyleKey(documentStyle);
              return style ? { "data-document-style": style, style: inlineCss(blockStyles[style].css) } : {};
            },
          },
        },
      },
      { types: ["heading"], attributes: { id: { default: null } } },
      ...(["bulletList", "orderedList"] as const).map((type) => ({
        types: [type],
        attributes: {
          listPreset: {
            default: null,
            parseHTML: (element: HTMLElement) => listPreset(type, element.getAttribute("data-list-preset")),
            renderHTML: (attrs: Record<string, unknown>) => {
              const preset = listPreset(type, attrs.listPreset);
              return preset ? { "data-list-preset": preset } : {};
            },
          },
        },
      })),
      {
        types: ["orderedList"],
        attributes: {
          outlineStart: {
            default: null,
            parseHTML: () => null,
            renderHTML: ({ start }) => Number.isInteger(start) && start > 1 && start <= 100_000
              ? { style: "--outline-start:" + (start - 1) } : {},
          },
        },
      },
      {
        types: ["codeBlock"],
        attributes: {
          wrapCode: {
            default: false,
            parseHTML: (element) => element.getAttribute("data-wrap-code") === "true",
            renderHTML: ({ wrapCode }) => wrapCode ? { "data-wrap-code": "true" } : {},
          },
          filename: {
            default: null, parseHTML: (element) => element.getAttribute("data-filename"),
            renderHTML: ({ filename }) => filename ? { "data-filename": filename } : {},
          },
          lineNumbers: {
            default: false, parseHTML: (element) => element.hasAttribute("data-line-numbers"),
            renderHTML: ({ lineNumbers }) => lineNumbers ? { "data-line-numbers": "true" } : {},
          },
          highlightLines: {
            default: null, parseHTML: (element) => element.getAttribute("data-highlight-lines"),
            renderHTML: ({ highlightLines }) => highlightLines ? { "data-highlight-lines": highlightLines } : {},
          },
        },
      },
    ];
  },
});

export const ArticleCodeBlock = CodeBlock.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      language: {
        default: null,
        parseHTML: (element) => codeLanguage(element.getAttribute("data-language") ??
          Array.from(element.firstElementChild?.classList ?? []).find((name) => name.startsWith("language-"))?.slice(9)),
        renderHTML: ({ language }) => codeLanguage(language) ? { "data-language": language } : {},
      },
    };
  },
  renderHTML({ node, HTMLAttributes }) {
    const language = codeLanguage(node.attrs.language);
    return ["pre", mergeAttributes(this.options.HTMLAttributes, HTMLAttributes), [
      "code", language && /^[\w+#-]+$/.test(language) ? { class: "language-" + language } : {}, 0,
    ]];
  },
});

const ArticleBulletList = BulletList.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      bullet: {
        default: null,
        parseHTML: (element) => bulletSymbol(element.getAttribute("data-bullet")),
        renderHTML: ({ bullet }) => {
          const symbol = bulletSymbol(bullet);
          return symbol ? { "data-bullet": symbol, style: "list-style-type:" + bulletCss(symbol) } : {};
        },
      },
    };
  },
});

const CharacterBorder = Mark.create({
  name: "characterBorder",
  parseHTML: () => [{ tag: "span[data-character-border]" }],
  renderHTML: () => ["span", { "data-character-border": "", style: "border:1px solid currentColor" }, 0],
});

const ReferenceStyle = Mark.create({
  name: "referenceStyle",
  addAttributes: () => ({ preset: { default: null, rendered: false } }),
  parseHTML: () => [{ tag: "span[data-reference-style]", getAttrs: (element) => ({
    preset: referenceStyleKey(element.getAttribute("data-reference-style")),
  }) }],
  renderHTML: ({ mark }) => {
    const preset = referenceStyleKey(mark.attrs.preset);
    return ["span", preset ? { "data-reference-style": preset, style: inlineCss(referenceStyles[preset].css) } : {}, 0];
  },
});

const Callout = Node.create({
  name: "callout", group: "block", content: "block+",
  addAttributes() {
    return {
      tone: {
        default: "info",
        parseHTML: (element) => element.getAttribute("data-tone"),
        renderHTML: ({ tone }) => ({ "data-tone": tone }),
      },
      emoji: {
        default: null,
        parseHTML: (element) => element.getAttribute("data-emoji"),
        renderHTML: ({ emoji }) => emoji ? { "data-emoji": emoji } : {},
      },
    };
  },
  parseHTML: () => [{ tag: "aside[data-callout]" }],
  renderHTML: ({ HTMLAttributes }) => ["aside", mergeAttributes({ "data-callout": "" }, HTMLAttributes), 0],
});

const JumpBreak = Node.create({
  name: "jumpBreak", group: "block", atom: true,
  parseHTML: () => [{ tag: "div[data-jump-break]" }],
  renderHTML: () => ["div", { "data-jump-break": "" }],
});

function readSketch(value: string | null) {
  try { return value ? JSON.parse(value) : null; } catch { return null; }
}

export const ResizableImage = Node.create({
  name: "resizableImage", group: "block", atom: true, draggable: true,
  addAttributes() {
    return {
      mediaId: { default: null }, src: { default: null }, srcset: { default: null }, sketchData: { default: null },
      pixelWidth: { default: null }, pixelHeight: { default: null },
      alt: { default: "" }, caption: { default: "" }, decorative: { default: false },
      width: { default: "100" }, align: { default: "center" }, wide: { default: false },
    };
  },
  parseHTML: () => [{ tag: "figure[data-image]", getAttrs: (element) => {
    const image = element.querySelector("img");
    return {
      mediaId: element.getAttribute("data-media-id"), src: image?.getAttribute("src"),
      sketchData: readSketch(element.getAttribute("data-sketch-data")),
      alt: image?.getAttribute("alt") ?? "", caption: element.querySelector("figcaption")?.textContent ?? "",
      width: element.style.width.replace("%", "") || "100", align: element.getAttribute("data-align"),
      wide: element.hasAttribute("data-wide"), decorative: image?.getAttribute("role") === "presentation",
    };
  } }],
  renderHTML: ({ node }) => {
    const { mediaId, src, srcset, alt, caption, decorative, width, align, wide, pixelWidth, pixelHeight, sketchData } = node.attrs;
    const img = ["img", {
      ...(src && { src }), ...(srcset && { srcset }), alt: decorative ? "" : alt,
      ...(decorative && { role: "presentation" }),
      ...(pixelWidth && pixelHeight && { width: pixelWidth, height: pixelHeight }), loading: "lazy", decoding: "async",
    }] as const;
    const attrs = {
      "data-image": "", "data-media-id": mediaId ?? "", "data-align": align,
      ...(sketchData && { "data-sketch-data": JSON.stringify(sketchData) }),
      ...(wide && { "data-wide": "" }), style: "width:" + width + "%",
    };
    return caption ? ["figure", attrs, img, ["figcaption", {}, caption]] : ["figure", attrs, img];
  },
});

const videoLayout = (attrs: Record<string, unknown>) => {
  const width = videoWidth(attrs.width);
  return {
    ...(width && { "data-width": width, style: "width:" + width + "%" }),
    ...(typeof attrs.align === "string" && { "data-align": attrs.align }),
  };
};

export const LocalVideo = Node.create({
  name: "localVideo", group: "block", atom: true,
  addAttributes() {
    return {
      mediaId: { default: null }, posterId: { default: null }, src: { default: null }, poster: { default: null },
      width: { default: null }, align: { default: null }, caption: { default: "" },
    };
  },
  parseHTML: () => [{ tag: "video[data-media-id]", getAttrs: (element) => ({
    mediaId: element.getAttribute("data-media-id"), posterId: element.getAttribute("data-poster-id"),
    src: element.getAttribute("src"), poster: element.getAttribute("poster"),
    width: videoWidth(element.getAttribute("data-width")), align: element.getAttribute("data-align"), caption: element.getAttribute("data-caption") ?? "",
  }) }],
  renderHTML: ({ node }) => ["video", {
    "data-media-id": node.attrs.mediaId ?? "",
    ...(node.attrs.posterId && { "data-poster-id": node.attrs.posterId }),
    ...(node.attrs.src && { src: node.attrs.src }), ...(node.attrs.poster && { poster: node.attrs.poster }),
    ...(node.attrs.caption && { "data-caption": node.attrs.caption }),
    ...videoLayout(node.attrs), preload: "metadata", controls: "", playsinline: "",
  }],
});

export const OnlineEmbed = Node.create({
  name: "onlineEmbed", group: "block", atom: true,
  addAttributes() {
    return {
      src: { default: null }, ratio: { default: "16/9" }, size: { default: "full" },
      width: { default: null }, align: { default: null }, caption: { default: "" },
    };
  },
  parseHTML: () => [{ tag: "figure[data-embed]", getAttrs: (element) => ({
    src: element.querySelector("iframe,video")?.getAttribute("src"), ratio: element.getAttribute("data-ratio"),
    size: element.getAttribute("data-size"), width: videoWidth(element.getAttribute("data-width")),
    align: element.getAttribute("data-align"), caption: element.querySelector("figcaption")?.textContent ?? "",
  }) }],
  renderHTML: ({ node }) => {
    const input = typeof node.attrs.src === "string" ? node.attrs.src : "";
    const embed = normalizeEmbed(input);
    const direct = directVideoSource(input);
    const figure = { "data-embed": "", "data-ratio": node.attrs.ratio, "data-size": node.attrs.size, ...videoLayout(node.attrs) };
    const caption = node.attrs.caption ? [["figcaption", {}, node.attrs.caption]] : [];
    if (embed) return ["figure", figure, ["iframe", { src: embed, loading: "lazy", title: node.attrs.caption || "Video", allowfullscreen: "",
      referrerpolicy: "strict-origin-when-cross-origin" }], ...caption];
    if (direct) return ["figure", figure, ["video", { src: direct, preload: "metadata", controls: "", playsinline: "" }], ...caption];
    return ["figure", figure, ...caption];
  },
});

export const PdfDocument = Node.create({
  name: "pdfDocument", group: "block", atom: true,
  addAttributes() {
    return { src: { default: null }, mediaId: { default: null }, size: { default: "medium" },
      align: { default: "center" }, zoom: { default: 100 } };
  },
  parseHTML: () => [{ tag: "article-pdf", getAttrs: (element) => ({
    src: element.querySelector("a")?.getAttribute("href"), mediaId: element.getAttribute("data-media-id"),
    size: element.getAttribute("data-pdf-size"), align: element.getAttribute("data-pdf-align"), zoom: element.getAttribute("data-pdf-zoom"),
  }) }],
  renderHTML: ({ node }) => {
    const { size, align, zoom } = pdfLayout(node.attrs);
    const src = pdfSource(node.attrs.src);
    return ["article-pdf", {
      "data-pdf-size": size, "data-pdf-align": align, "data-pdf-zoom": zoom,
      ...(node.attrs.mediaId && { "data-media-id": node.attrs.mediaId }),
    }, ...(src ? [["a", { href: src, target: "_blank", rel: "noopener noreferrer" }, "PDF"]] : [])];
  },
});

export const AudioPlayer = Node.create({
  name: "audioPlayer", group: "block", atom: true,
  addAttributes() {
    return { src: { default: null }, mediaId: { default: null } };
  },
  parseHTML: () => [{ tag: "audio", getAttrs: (element) => ({
    src: element.getAttribute("src"), mediaId: element.getAttribute("data-media-id"),
  }) }],
  renderHTML: ({ node }) => ["article-audio", ["audio", {
    ...(node.attrs.mediaId && { "data-media-id": node.attrs.mediaId }),
    ...(node.attrs.src && { src: node.attrs.src }), controls: "", preload: "metadata",
  }]],
});

const ArticleTaskList = TaskList.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      strikeChecked: {
        default: null,
        parseHTML: (element) => checklistStrike(element.getAttribute("data-strike-checked")),
        renderHTML: ({ strikeChecked }) => typeof strikeChecked === "boolean" ? { "data-strike-checked": String(strikeChecked) } : {},
      },
    };
  },
});

export const articleExtensions = [
  StarterKit.configure({ heading: false, bulletList: false, codeBlock: false, link: { openOnClick: false } }),
  ArticleHeading, ArticleBulletList, ArticleCodeBlock, Subscript, Superscript, ArticleTaskList, TaskItem.configure({ nested: true, HTMLAttributes: { "data-type": "taskItem" } }), TableKit,
  Details.configure({ persist: true }), DetailsSummary, DetailsContent,
  Formatting, FontStyle, CharacterBorder, ReferenceStyle,
  colorMark("highlight", "mark", "background-color", highlightTokens),
  Footnote, EditorComment, EditorCommentAnchor, InlineMath, MathBlock,
  Callout, JumpBreak, ResizableImage, LocalVideo, OnlineEmbed, AudioPlayer, PdfDocument,
];
