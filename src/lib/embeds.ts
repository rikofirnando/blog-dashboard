export const embedHosts = ["www.youtube-nocookie.com", "player.vimeo.com"];

export function normalizeEmbed(value: string) {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || url.port) return;
    if (["youtube.com", "www.youtube.com", "youtu.be", "www.youtube-nocookie.com"].includes(url.hostname)) {
      const id = url.hostname === "youtu.be" ? url.pathname.slice(1)
        : url.pathname.startsWith("/embed/") ? url.pathname.slice(7) : url.searchParams.get("v");
      return id && /^[a-zA-Z0-9_-]{11}$/.test(id) ? "https://www.youtube-nocookie.com/embed/" + id : undefined;
    }
    if (["vimeo.com", "www.vimeo.com", "player.vimeo.com"].includes(url.hostname)) {
      const id = url.pathname.match(/^\/(?:video\/)?(\d{1,15})$/)?.[1];
      return id ? "https://player.vimeo.com/video/" + id : undefined;
    }
  } catch {
    return;
  }
}
