import { normalizeEmbed } from "./embeds";

export function httpsMediaUrl(value: unknown) {
  if (typeof value !== "string" || value.length > 2048 || !/^https:\/\//i.test(value) || /[\s\\\u0000-\u001f\u007f]/u.test(value)) return;
  try {
    const url = new URL(value);
    if (!url.username && !url.password) return url;
  } catch {
    return;
  }
}

export function audioSource(value: unknown) {
  return httpsMediaUrl(value)?.href;
}

export function directVideoSource(value: unknown) {
  const url = httpsMediaUrl(value);
  return url && /\.(mp4|webm|ogv)$/i.test(url.pathname) ? url.href : undefined;
}

export function videoSource(value: string) {
  return normalizeEmbed(value) ?? directVideoSource(value);
}

export const videoAlignments = ["left", "center", "right"] as const;
export const videoRatios = ["16/9", "4/3", "9/16"] as const;
export const legacyVideoSizes = { small: 33, medium: 66, full: 100 } as const;

export function videoWidth(value: unknown) {
  const width = typeof value === "string" && /^\d{1,3}$/.test(value) ? Number(value) : value;
  return typeof width === "number" && Number.isInteger(width) && width >= 10 && width <= 100 ? width : undefined;
}
