export const embedHosts = ["www.youtube-nocookie.com", "player.vimeo.com"];

const youtubeHosts = ["youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be", "www.youtube-nocookie.com"];

function startSeconds(value: string | null) {
  if (!value) return;
  const clock = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/i.exec(value);
  const seconds = /^\d+$/.test(value) ? Number(value)
    : clock ? Number(clock[1] ?? 0) * 3600 + Number(clock[2] ?? 0) * 60 + Number(clock[3] ?? 0) : 0;
  return Number.isSafeInteger(seconds) && seconds > 0 ? seconds : undefined;
}

export function parseYouTube(value: string) {
  const url = URL.parse(value);
  if (!url || url.protocol !== "https:" || url.username || url.password || url.port || !youtubeHosts.includes(url.hostname)) return;
  const id = url.hostname === "youtu.be" ? /^\/([\w-]+)\/?$/.exec(url.pathname)?.[1]
    : url.pathname === "/watch" && url.hostname !== "www.youtube-nocookie.com" ? url.searchParams.get("v")
    : /^\/(?:embed|shorts)\/([\w-]+)\/?$/.exec(url.pathname)?.[1];
  if (!id || !/^[\w-]{11}$/.test(id)) return;
  const fragment = new URLSearchParams(url.hash.slice(1));
  return { id, start: startSeconds(url.searchParams.get("start")) ?? startSeconds(url.searchParams.get("t")) ?? startSeconds(fragment.get("t")) };
}

export function youtubeWatchUrl({ id, start }: NonNullable<ReturnType<typeof parseYouTube>>) {
  return "https://www.youtube.com/watch?v=" + id + (start ? "&t=" + start + "s" : "");
}

export function youtubePlayerUrl({ id, start }: NonNullable<ReturnType<typeof parseYouTube>>) {
  return "https://www.youtube-nocookie.com/embed/" + id + (start ? "?start=" + start : "");
}

export function needsYouTubeThumbnailFallback(naturalWidth: number, failed: boolean) {
  return failed || (naturalWidth > 0 && naturalWidth <= 120);
}

export function normalizeEmbed(value: string) {
  const video = parseYouTube(value);
  if (video) return youtubePlayerUrl(video);
  const url = URL.parse(value);
  if (url?.protocol !== "https:" || url.username || url.password || url.port) return;
  if (["vimeo.com", "www.vimeo.com", "player.vimeo.com"].includes(url.hostname)) {
    const id = url.pathname.match(/^\/(?:video\/)?(\d{1,15})$/)?.[1];
    return id ? "https://player.vimeo.com/video/" + id : undefined;
  }
}
