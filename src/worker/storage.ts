import { mkdir, open, rm } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { fileTypeFromBuffer } from "file-type";
import sanitizeHtml from "sanitize-html";
import { z } from "zod";
import { openPromise } from "yauzl";
import { uploadLimit } from "../lib/media-input";
import { documentFormats, mediaAssetPattern, videoFormats } from "../lib/media-path";
import { AuthError } from "../server/auth/errors";

export const uploadsRoot = () => path.resolve(/*turbopackIgnore: true*/ process.env.UPLOADS_DIR ?? path.join(process.cwd(), "uploads"));
export const stagingRoot = () => path.join(uploadsRoot(), ".staging");
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
export const stagingKeyPattern = /^(?:raw-|[a-f0-9-]{36}--)[a-f0-9-]{36}$/;
export function stagePath(key: string) {
  if (!stagingKeyPattern.test(key)) throw new Error("Invalid upload key");
  return path.join(stagingRoot(), key);
}

export async function prepareStorage() {
  await mkdir(stagingRoot(), { recursive: true, mode: 0o700 });
}

export async function removeStage(key: string) {
  const file = stagePath(key);
  await Promise.all([rm(file, { force: true }), rm(file + ".json", { force: true })]);
}

export function storagePathFor(id: string, createdAt: Date, extension: string) {
  if (!uuid.test(id)) throw new Error("Invalid asset id");
  return createdAt.toISOString().slice(0, 7).replace("-", "/") + "/" + id + "." + extension;
}
export function finalPath(relative: string) {
  if (!mediaAssetPattern.test(relative)) throw new Error("Invalid path for media asset");
  return path.join(/*turbopackIgnore: true*/ uploadsRoot(), relative);
}

function imageLimit() {
  return z.coerce.number().int().min(1).max(uploadLimit).catch(20_000_000).parse(process.env.IMAGE_UPLOAD_MAX_BYTES);
}

const raster = new Set(["image/jpeg", "image/png", "image/gif", "image/webp", "image/avif", "image/heic",
  "image/heif", "image/heic-sequence", "image/heif-sequence"]);
const video = new Map(Object.entries(videoFormats));
const documents = new Map(Object.entries(documentFormats).map(([extension, mime]) => [mime as string, extension]));
const legacyOffice = new Set(["doc", "xls", "ppt"]);
const audioExtensions = new Map([
  ["audio/mpeg", "mp3"], ["audio/wav", "wav"], ["audio/ogg", "ogg"], ["audio/ogg; codecs=opus", "ogg"],
  ["audio/x-m4a", "m4a"], ["audio/mp4", "m4a"], ["audio/aac", "aac"], ["audio/flac", "flac"],
]);
const svgPrefix = /^\s*(?:<\?xml[^>]*\?>\s*)?<svg(?:\s|>)/i;

const officeEntries = new Map([
  ["docx", "word/document.xml"], ["xlsx", "xl/workbook.xml"], ["pptx", "ppt/presentation.xml"],
]);

async function containsOfficeDocument(file: string, entry: string) {
  const zip = await openPromise(file, { lazyEntries: true, autoClose: false }).catch(() => undefined);
  if (!zip) return false;
  try {
    let count = 0;
    let contentTypes = false;
    let contents = false;
    for await (const { fileName } of zip.eachEntry()) {
      if (++count > 2048) break;
      if (fileName === "[Content_Types].xml") contentTypes = true;
      if (fileName === entry) contents = true;
      if (contentTypes && contents) return true;
    }
  } catch {
    return false;
  } finally { zip.close(); }
  return false;
}

export async function classify(file: string, size: number, canUploadSvg: boolean, notionImport = false, filename?: string) {
  if (!Number.isSafeInteger(size) || size < 1 || size > uploadLimit) throw new AuthError(413, { error: "UPLOAD_TOO_LARGE" });
  const handle = await open(file, "r");
  let prefix: Buffer;
  try {
    const { buffer, bytesRead } = await handle.read(Buffer.alloc(65_536), 0, 65_536, 0);
    prefix = buffer.subarray(0, bytesRead);
  } finally {
    await handle.close();
  }
  const detected = await fileTypeFromBuffer(prefix).catch(() => undefined);
  const declared = filename?.split(".").at(-1)?.toLowerCase() ?? "";
  let mime = detected?.mime ?? (svgPrefix.test(prefix.toString("utf8")) ? "image/svg+xml" : undefined);
  if (!notionImport) {
    const officeEntry = mime === "application/zip" ? officeEntries.get(declared) : undefined;
    if (officeEntry) {
      if (!await containsOfficeDocument(file, officeEntry)) throw new AuthError(415, { error: "UNSUPPORTED_MEDIA" });
      mime = documentFormats[declared as keyof typeof documentFormats];
    }
    if (mime === "application/x-cfb" && legacyOffice.has(declared)) mime = documentFormats[declared as keyof typeof documentFormats];
    if ((!mime || mime === "text/csv") && ["txt", "md", "csv"].includes(declared)) {
      const payload = new TextDecoder("utf-8", { fatal: true });
      const text = (() => { try { return payload.decode(prefix, { stream: size > prefix.length }); } catch { return ""; } })();
      if (text && !/[\u0000-\u0008\u000e-\u001f\u007f]/.test(text)) mime = documentFormats[declared as keyof typeof documentFormats];
    }
  }
  const audioExtension = mime && !notionImport ? audioExtensions.get(mime) : undefined;
  const videoExtension = mime && (!notionImport || ["video/mp4", "video/webm"].includes(mime)) ? video.get(mime) : undefined;
  const fileExtension = mime && (!notionImport || mime === "application/pdf") ? documents.get(mime) : undefined;
  const kind = mime && (raster.has(mime) || mime === "image/svg+xml") ? "image"
    : videoExtension ? "video" : audioExtension ? "audio" : fileExtension ? "file" : undefined;
  if (!mime || !kind) throw new AuthError(415, { error: "UNSUPPORTED_MEDIA" });
  if (mime === "image/svg+xml" && !canUploadSvg) throw new AuthError(415, { error: "SVG_REQUIRES_SUPER_ADMIN" });
  if (kind === "image" && size > imageLimit()) throw new AuthError(413, { error: "IMAGE_TOO_LARGE" });
  return { mime, kind, originalExtension: detected?.ext ?? (kind === "image" ? "svg" : declared),
    extension: kind === "image" ? "webp" : videoExtension ?? fileExtension ?? audioExtension! } as const;
}

const paint = /^(?:none|currentColor|[a-zA-Z]{1,20}|#[0-9a-fA-F]{3,8})$/;
const shapeTags = ["svg", "g", "path", "rect", "circle", "ellipse", "line", "polyline", "polygon"];
const svgAttrs = ["viewBox", "width", "height", "x", "y", "x1", "x2", "y1", "y2", "cx", "cy", "r", "rx", "ry",
  "d", "points", "transform", "fill", "fill-rule", "stroke", "stroke-width", "stroke-linecap",
  "stroke-linejoin", "opacity", "fill-opacity", "stroke-opacity"];

export function cleanSvg(bytes: Buffer) {
  const source = bytes.toString("utf8");
  if (!svgPrefix.test(source) || /<!\s*(?:doctype|entity)/i.test(source)) throw new AuthError(415, { error: "INVALID_SVG" });
  const result = sanitizeHtml(source, {
    allowedTags: shapeTags,
    parser: { lowerCaseAttributeNames: false, lowerCaseTags: false },
    allowedAttributes: { "*": svgAttrs, svg: ["xmlns"] },
    selfClosing: shapeTags.filter((tag) => !["svg", "g"].includes(tag)),
    transformTags: {
      "*": (tagName, attribs) => ({
        tagName,
        attribs: {
          ...Object.fromEntries(Object.entries(attribs).filter(([key, value]) =>
            ["fill", "stroke"].includes(key) ? paint.test(value) : /^[\w\d., ()%+-]{1,100000}$/u.test(value),
          )),
          ...(tagName === "svg" ? { xmlns: "http://www.w3.org/2000/svg" } : {}),
        },
      }),
    },
  }).trim();
  if (!result.startsWith("<svg") || !result.endsWith("</svg>")) throw new AuthError(415, { error: "INVALID_SVG" });
  return Buffer.from(result);
}

export const sharpInput = { limitInputPixels: 40_000_000, failOn: "error" } as const;
export const imageMetadata = (source: AppImage) => sharp(source, sharpInput).metadata();
export type AppImage = string | Buffer;
