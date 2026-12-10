import { getSchema, type JSONContent } from "@tiptap/core";
import { z } from "zod";
import { alignments, articleExtensions, colorTokens, fontSizes, highlightTokens } from "../../editor/extensions";
import { blockStyleKey, bulletSymbol, directions, fontStack, headingLevels, hexColor, referenceStyleKey, validIndent } from "../../editor/appearance";
import { validBlockSpacing, validLineSpacing } from "../../editor/spacing";
import { checklistStrike, listPreset } from "../../editor/list-presets";
import { codeLanguage } from "../../lib/code-language";
import { annotationLimit, commentThread } from "../../lib/editor-comments";
import { mediaIdFromPath } from "../../lib/media-path";
import { pdfLayout, pdfLinkInput } from "../../lib/pdf-input";
import { audioSource, videoAlignments, videoRatios, videoSource, videoWidth } from "../../lib/media-url";
import { sketchHeight, sketchInput, sketchPng, sketchWidth } from "../../lib/sketch-input";
import { AuthError } from "../auth/errors";

export const articleSchema = getSchema(articleExtensions);
const uuid = z.uuid();
const oneOf = (set: readonly string[], value: unknown) => typeof value === "string" && set.includes(value) ? value : undefined;
const string = (value: unknown, max: number) => typeof value === "string" ? value.slice(0, max) : "";
const positive = (value: unknown, max: number) => typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= max
  ? value : undefined;
const mediaKinds = { resizableImage: "image", localVideo: "video", audioPlayer: "audio", pdfDocument: "file" } as const;
function safeLink(value: string) {
  if (!value || /[\s\\\u0000-\u001f\u007f]/u.test(value)) return;
  if (value.startsWith("#") || /^\/(?!\/)/.test(value)) return value;
  try {
    const url = new URL(value);
    if (["http:", "https:", "mailto:"].includes(url.protocol) && !url.username && !url.password) return value;
  } catch {
    return;
  }
}

function cleanMarks(marks: JSONContent["marks"] = []) {
  const deduped = new Map<string, NonNullable<JSONContent["marks"]>[number]>();
  for (const mark of marks) {
    if (!mark || typeof mark !== "object" || typeof mark.type !== "string" || !Object.hasOwn(articleSchema.marks, mark.type)) continue;
    const attrs = mark.attrs ?? {};
    if (mark.type === "link") {
      const href = safeLink(string(attrs.href, 2048));
      if (!href) continue;
      const relationship = string(attrs.rel, 100).split(/\s+/).filter((part) => ["nofollow", "sponsored"].includes(part));
      deduped.set(mark.type, { type: mark.type, attrs: {
        href, target: attrs.target === "_blank" ? "_blank" : null,
        rel: href.startsWith("http") || attrs.target === "_blank" ? ["noopener", "noreferrer", ...new Set(relationship)].join(" ") : null,
      } });
    } else if (mark.type === "highlight" || mark.type === "textStyle") {
      const token = oneOf(mark.type === "highlight" ? highlightTokens : colorTokens, attrs.token);
      const fontFamily = mark.type === "textStyle" && fontStack(attrs.fontFamily) ? attrs.fontFamily : undefined;
      const fontSize = mark.type === "textStyle" ? oneOf(fontSizes, attrs.fontSize) : undefined;
      const color = hexColor(attrs.color);
      if (token || color || fontFamily || fontSize) {
        deduped.set(mark.type, { type: mark.type, attrs: { token: color ? undefined : token, color, fontFamily, fontSize } });
      }
    } else if (mark.type === "editorCommentAnchor") {
      const thread = commentThread.safeParse(attrs.thread).data;
      if (thread) deduped.set(mark.type + thread.id, { type: mark.type, attrs: { thread } });
    } else if (mark.type === "referenceStyle") {
      const preset = referenceStyleKey(attrs.preset);
      if (preset) deduped.set(mark.type, { type: mark.type, attrs: { preset } });
    } else {
      deduped.set(mark.type, { type: mark.type });
    }
  }
  return [...deduped.values()];
}

function attributes(node: JSONContent): Record<string, unknown> {
  const a = node.attrs ?? {};
  const spacing = () => ({ spaceBefore: validBlockSpacing(a.spaceBefore), spaceAfter: validBlockSpacing(a.spaceAfter) });
  switch (node.type) {
    case "heading":
    case "paragraph":
      return {
        ...(node.type === "heading" ? { level: headingLevels.includes(a.level) ? a.level : 2 } : { documentStyle: blockStyleKey(a.documentStyle) }),
        textAlign: oneOf(alignments, a.textAlign), lineSpacing: validLineSpacing(a.lineSpacing), ...spacing(),
        direction: oneOf(directions, a.direction), indent: validIndent(a.indent) || undefined,
      };
    case "blockquote":
      return { documentStyle: blockStyleKey(a.documentStyle) };
    case "bulletList":
      return { bullet: bulletSymbol(a.bullet), listPreset: listPreset(node.type, a.listPreset) };
    case "orderedList":
      return { start: positive(a.start, 100_000), listPreset: listPreset(node.type, a.listPreset) };
    case "taskList":
      return { strikeChecked: checklistStrike(a.strikeChecked) };
    case "listItem":
      return spacing();
    case "taskItem":
      return { checked: a.checked === true, ...spacing() };
    case "details":
      return { open: a.open === true };
    case "tableCell":
    case "tableHeader":
      return { colspan: positive(a.colspan, 32), rowspan: positive(a.rowspan, 32) };
    case "callout":
      return { tone: oneOf(["info", "tip", "warning", "danger"], a.tone) ?? "info", emoji: string(a.emoji, 16) };
    case "footnote":
      return { text: string(a.text, annotationLimit).trim() };
    case "editorComment":
      return { text: string(a.text, annotationLimit).trim(), thread: commentThread.safeParse(a.thread).data };
    case "codeBlock":
      return {
        language: codeLanguage(a.language), wrapCode: a.wrapCode === true,
        filename: string(a.filename, 100), lineNumbers: a.lineNumbers === true,
        highlightLines: /^[\d,\- ]{1,100}$/.test(string(a.highlightLines, 101)) ? a.highlightLines : null,
      };
    case "resizableImage": {
      const width = typeof a.width === "string" && /^\d{1,3}$/.test(a.width) ? Number(a.width) : a.width;
      const mediaId = uuid.safeParse(a.mediaId).data;
      const sketchData = mediaId ? undefined : sketchInput.safeParse(a.sketchData).data;
      const src = sketchData ? sketchPng.safeParse(a.src).data : undefined;
      if (a.sketchData && !mediaId && !src) throw new AuthError(422, { error: "INVALID_DOCUMENT" });
      return {
        mediaId, ...(src && { src, sketchData, pixelWidth: sketchData?.canvasWidth ?? sketchWidth, pixelHeight: sketchData?.canvasHeight ?? sketchHeight }), alt: string(a.alt, 500), caption: string(a.caption, 1000),
        width: positive(width, 100) ?? 100, align: oneOf(["left", "center", "right"], a.align) ?? "center",
        wide: a.wide === true, decorative: a.decorative === true,
      };
    }
    case "localVideo":
      return {
        mediaId: uuid.safeParse(a.mediaId).data, posterId: uuid.safeParse(a.posterId).data,
        width: videoWidth(a.width), align: oneOf(videoAlignments, a.align), caption: string(a.caption, 1000) || undefined,
      };
    case "onlineEmbed":
      return {
        src: videoSource(string(a.src, 2048)),
        ratio: oneOf(videoRatios, a.ratio) ?? "16/9",
        size: oneOf(["small", "medium", "full"], a.size) ?? "full",
        width: videoWidth(a.width), align: oneOf(videoAlignments, a.align), caption: string(a.caption, 1000) || undefined,
      };
    case "pdfDocument":
      return { ...pdfLayout(a), ...(a.mediaId ? { mediaId: uuid.safeParse(a.mediaId).data } : { src: pdfLinkInput.safeParse(a.src).data }) };
    case "audioPlayer":
      return a.mediaId ? { mediaId: uuid.safeParse(a.mediaId).data } : { src: audioSource(a.src) };
    default:
      return {};
  }
}

export function normalizeArticle(source: JSONContent) {
  const media = new Map<string, "image" | "video" | "audio" | "file">();
  let breaks = 0;
  let missingAlt = false;
  let missingMedia = false;

  function asset(id: unknown, kind: "image" | "video" | "audio" | "file", optional = false) {
    if (!id && optional) return;
    if (typeof id !== "string" || (media.has(id) && media.get(id) !== kind)) {
      missingMedia = true;
      return;
    }
    media.set(id, kind);
  }

  function visit(node: JSONContent): JSONContent | undefined {
    const type = node.type;
    if (!type || !Object.hasOwn(articleSchema.nodes, type)) return;
    const attrs = attributes(node);
    if (type === "onlineEmbed" && !attrs.src) return;
    if (Object.hasOwn(mediaKinds, type) && !(attrs.src && type !== "localVideo")) {
      asset(attrs.mediaId, mediaKinds[type as keyof typeof mediaKinds]);
      if (type === "localVideo") asset(attrs.posterId, "image", true);
    }
    if (type === "resizableImage" && !attrs.decorative && !String(attrs.alt).trim()) missingAlt = true;
    if (type === "jumpBreak") breaks++;
    const marks = cleanMarks(node.marks);
    for (const mark of marks) {
      const href = mark.attrs?.href;
      if (mark.type === "link" && typeof href === "string" && href.startsWith("/uploads/notion-import/") && href.endsWith(".pdf")) {
        asset(mediaIdFromPath(href.slice(9)), "file");
      }
    }
    if (type === "text") return node.text ? { type, text: node.text, marks } : undefined;
    const content = node.content?.flatMap((child) => visit(child) ?? []) ?? [];
    if (type === "doc" && !content.length) content.push({ type: "paragraph" });
    return {
      type, attrs: Object.fromEntries(Object.entries(attrs).filter((entry) => entry[1] !== undefined)),
      ...(marks.length ? { marks } : {}), ...(content.length ? { content } : {}),
    };
  }

  const content = visit(source)!;
  try {
    articleSchema.nodeFromJSON(content).check();
  } catch {
    throw new AuthError(422, { error: "INVALID_DOCUMENT" });
  }
  return { content, media, breaks, missingAlt, missingMedia };
}
