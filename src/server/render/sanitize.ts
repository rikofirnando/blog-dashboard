import { sketchPng } from "../../lib/sketch-input";
import sanitizeHtml from "sanitize-html";
import { colorTokens, highlightColor, highlightTokens } from "../../editor/extensions";
import { blockStyles, bulletCssPattern, fontStack, headingSizes, indentMargin, maxIndent, recommendedFonts, referenceStyles } from "../../editor/appearance";
import { blockSpacingPattern, lineSpacingPattern } from "../../editor/spacing";
import { mediaAssetPattern } from "../../lib/media-path";
import { audioSource, directVideoSource } from "../../lib/media-url";
import { embedHosts, normalizeEmbed } from "../../lib/embeds";

const tokenPattern = (tokens: readonly string[]) => new RegExp("^var\\(--color-(?:" + tokens.join("|") + ")\\)$");
const color = /^#[\da-f]{3,8}$/i;
const local = (value?: string) => !!value && value.startsWith("/uploads/") && mediaAssetPattern.test(value.slice(9));
const exact = (value: string) => new RegExp("^" + value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "$");
const stylePresets: Record<string, RegExp[]> = {};
for (const { css } of [...Object.values(blockStyles), ...Object.values(referenceStyles)]) {
  for (const [property, value] of Object.entries(css)) (stylePresets[property] ??= []).push(exact(value));
}
const allowedStyles: NonNullable<sanitizeHtml.IOptions["allowedStyles"]> = {
  "*": {
    ...stylePresets,
    "text-align": [/^(?:left|right|center|justify)$/],
    "line-height": [lineSpacingPattern],
    "margin-block-start": [blockSpacingPattern],
    "margin-block-end": [blockSpacingPattern],
    "margin-inline-start": Array.from({ length: maxIndent }, (_, index) => exact(indentMargin(index + 1))),
    "font-size": [...stylePresets["font-size"], ...headingSizes.slice(5).map(exact)],
  },
  video: { width: [/^(?:[1-9]\d|100)%$/] },
  figure: { width: [/^\d{1,3}%$/] },
  span: {
    color: [tokenPattern(colorTokens), color], "font-style": [/^italic$/], "font-weight": [/^bold$/, ...stylePresets["font-weight"]],
    "--shiki-dark": [color], border: [/^1px solid currentColor$/i],
    "font-family": [...recommendedFonts.map(([name]) => exact(fontStack(name)!)), /^"local-font-[a-f0-9]{32}", sans-serif$/],
  },
  mark: { "background-color": [color, ...highlightTokens.map((token) => exact(highlightColor(token)))] },
  ul: { "list-style-type": [bulletCssPattern] },
  li: { "padding-block-start": [blockSpacingPattern], "padding-block-end": [blockSpacingPattern] },
  ol: { "--outline-start": [/^\d{1,5}$/] },
  pre: { color: [color], "background-color": [color], "--shiki-dark": [color], "--shiki-dark-bg": [color] },
};

export function sanitizeArticle(html: string) {
  return sanitizeHtml(html, {
    allowedTags: [
      "p", "h2", "h3", "h4", "h5", "h6", "strong", "em", "u", "s", "code", "sub", "sup", "mark",
      "span", "ul", "ol", "li", "blockquote", "aside", "details", "summary", "div", "label", "input",
      "table", "tbody", "thead", "tr", "th", "td", "colgroup", "col", "pre", "hr", "br", "a",
      "figure", "figcaption", "img", "video", "iframe", "article-audio", "audio", "article-pdf",
    ],
    allowedAttributes: {
      "*": ["style"],
      h2: ["id", "dir", "data-indent"], h3: ["id", "dir", "data-indent"], h4: ["id", "dir", "data-indent"],
      h5: ["id", "dir", "data-indent"], h6: ["id", "dir", "data-indent", "data-heading-level", "aria-level"],
      p: ["dir", "data-indent", "data-document-style"], blockquote: ["data-document-style"],
      a: ["href", "target", "rel"], sup: ["id"],
      img: ["src", "srcset", "alt", "role", "loading", "decoding", "width", "height"],
      video: ["src", "poster", "preload", "controls", "playsinline", "data-media-id", "data-poster-id", "data-width", "data-align", "data-caption"],
      "article-pdf": ["data-media-id", "data-pdf-size", "data-pdf-align", "data-pdf-zoom"],
      audio: ["src", "preload", "controls", "data-media-id"],
      iframe: ["src", "title", "loading", "referrerpolicy", "allowfullscreen"],
      figure: ["data-image", "data-media-id", "data-align", "data-wide", "data-embed", "data-ratio", "data-size", "data-width", "data-filename"],
      ol: ["start", "data-list-preset"], ul: ["data-type", "data-bullet", "data-strike-checked", "data-list-preset"], li: ["id", "data-type", "data-checked"],
      input: ["type", "checked", "disabled"], details: ["open", "data-type"],
      div: ["data-type", "data-jump-break"], aside: ["data-callout", "data-tone", "data-emoji"],
      th: ["colspan", "rowspan"], td: ["colspan", "rowspan"],
      span: ["class", "data-token", "data-color", "data-font-family", "data-font-size", "data-character-border", "data-reference-style"],
      mark: ["data-token", "data-color"], pre: ["class", "tabindex", "data-line-numbers", "data-language", "data-wrap-code", "data-highlight-lines", "data-math"],
      code: ["class", "data-language", "data-math"],
    },
    allowedClasses: { pre: ["shiki", "github-light", "github-dark", "shiki-themes"], span: ["line", "highlighted"], code: ["language-*"] },
    allowedStyles,
    allowedSchemes: ["http", "https", "mailto"],
    allowedSchemesByTag: { iframe: ["https"], audio: ["https"], img: ["data", "https", "http"] },
    allowedIframeHostnames: embedHosts,
    allowIframeRelativeUrls: false,
    allowProtocolRelative: false,
    transformTags: {
      a: (tagName, attribs) => {
        if (attribs.target === "_blank") {
          attribs.rel = [...new Set([...(attribs.rel ?? "").split(/\s+/).filter(Boolean), "noopener", "noreferrer"])].join(" ");
        } else {
          delete attribs.target;
        }
        return { tagName, attribs };
      },
      iframe: (tagName, attribs) => {
        const canonical = normalizeEmbed(attribs.src ?? "");
        if (canonical !== attribs.src) delete attribs.src;
        attribs.loading = "lazy";
        attribs.referrerpolicy = "strict-origin-when-cross-origin";
        return { tagName, attribs };
      },
      input: (tagName, attribs) => ({ tagName, attribs: { type: "checkbox", disabled: "", ...("checked" in attribs && { checked: "" }) } }),
      img: (tagName, attribs) => {
        if (!local(attribs.src) && !sketchPng.safeParse(attribs.src).success) delete attribs.src;
        if (attribs.srcset?.split(",").some((candidate) => {
          const [url, descriptor] = candidate.trim().split(/\s+/);
          return !local(url) || !/^\d{1,4}w$/.test(descriptor);
        })) delete attribs.srcset;
        return { tagName, attribs };
      },
      audio: (tagName, attribs) => {
        if (!local(attribs.src) && !audioSource(attribs.src)) delete attribs.src;
        return { tagName, attribs };
      },
      video: (tagName, attribs) => {
        if (!local(attribs.src) && !directVideoSource(attribs.src)) delete attribs.src;
        if (!local(attribs.poster)) delete attribs.poster;
        return { tagName, attribs };
      },
    },
    exclusiveFilter: ({ tag, attribs }) => ["iframe", "img", "video", "audio"].includes(tag) && !attribs.src,
  });
}
