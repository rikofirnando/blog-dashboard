import { describe, expect, it } from "vitest";
import { needsYouTubeThumbnailFallback, normalizeEmbed, parseYouTube, youtubeWatchUrl } from "./embeds";

const id = "dQw4w9WgXcQ";

describe("URL YouTube", () => {
  it.each([
    ["https://www.youtube.com/watch?v=" + id + "&t=1h2m3s", 3723],
    ["https://youtu.be/" + id + "?t=45", 45],
    ["https://m.youtube.com/shorts/" + id + "?start=12&t=45", 12],
    ["https://www.youtube-nocookie.com/embed/" + id + "?start=15", 15],
    ["https://youtube.com/embed/" + id + "#t=2m", 120],
  ])("mengenali %s dan posisi mulai", (url, start) => {
    const video = parseYouTube(url);
    expect(video).toEqual({ id, start });
    expect(normalizeEmbed(url)).toBe("https://www.youtube-nocookie.com/embed/" + id + "?start=" + start);
    expect(youtubeWatchUrl(video!)).toBe("https://www.youtube.com/watch?v=" + id + "&t=" + start + "s");
  });

  it.each([
    "bukan-url", "https://youtube.com.evil.test/watch?v=" + id, "https://youtu.be:444/" + id,
    "https://user@youtu.be/" + id, "https://youtube.com/playlist?v=" + id, "https://youtu.be/pendek",
  ])("mengabaikan URL tidak valid %s", (url) => {
    expect(parseYouTube(url)).toBeUndefined();
    expect(normalizeEmbed(url)).toBeUndefined();
  });

  it("mengabaikan nilai waktu yang tidak valid tanpa kehilangan videonya", () => {
    expect(normalizeEmbed("https://youtu.be/" + id + "?start=-2&t=tidak-valid")).toBe("https://www.youtube-nocookie.com/embed/" + id);
    expect(normalizeEmbed("https://vimeo.com/1928")).toBe("https://player.vimeo.com/video/1928");
  });
});

describe("Fallback thumbnail YouTube", () => {
  it.each([
    [0, false, false], [0, true, true], [120, false, true], [121, false, false], [1280, false, false],
  ])("menentukan fallback untuk naturalWidth %i dan status error %s", (width, failed, expected) => {
    expect(needsYouTubeThumbnailFallback(width, failed)).toBe(expected);
  });
});
