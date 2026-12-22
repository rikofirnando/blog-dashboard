import { describe, expect, it } from "vitest";
import { creativeSize, adInput, adSettings, adStatus, placements } from "./ads-input";

const banner = {
  position: "top", name: "Test", url: "https://example.org", imageUrl: "/uploads/2026/12/banner.webp",
  duration: { days: 1, hours: 0, minutes: 0 }, enabled: true,
};
const save = (fields: object) => adInput.safeParse({ action: "save", banner: { ...banner, ...fields } });

describe("Kreatif artikel", () => {
  it.each(["url", "imageUrl", "mobileImageUrl"])("memvalidasi %s", key => {
    for (const value of ["javascript:alert(1)", "data:text/html,1", "//host", "/uploads/../a.png", "https://a:b@example.org"]) {
      expect(save({ [key]: value }).success).toBe(false);
    }
    expect(save({ [key]: "https://cdn.example.org/a.jpg" }).success).toBe(true);
  });
  it("membatasi dimensi dan mencocokkan posisi", () => {
    for (const fields of [{ maxWidth: 119 }, { maxWidth: 1201 }, { maxHeight: 49 }, { maxHeight: 901 },
      { preset: "custom" }, { placement: "article_bottom" }]) expect(save(fields).success).toBe(false);
    for (const [position, placement] of Object.entries(placements)) {
      expect(save({ position, placement, preset: "custom", maxWidth: 1200, maxHeight: 50 }).success).toBe(true);
    }
  });
  it("memisahkan ukuran kustom dari preset perangkat lain", () => {
    const options = { preset: "custom", mobilePreset: "300x250", maxWidth: 970, maxHeight: 90 } as const;
    expect(creativeSize("top", true, options)).toEqual({ width: 300, height: 250 });
    expect(creativeSize("top", false, options)).toEqual({ width: 970, height: 90 });
    expect(creativeSize("right", false, {})).toEqual({ width: 300, height: 600 });
  });
  it("menerima promo lengkap dan menahan draft", () => {
    const promo = { kind: "promo", imageUrl: undefined, headline: "Promo", description: "Info", cta: "Buka" };
    expect(save(promo).success).toBe(true);
    expect(save({ ...promo, url: "" }).success).toBe(false);
    const ads = adSettings.parse({ enabled: true, slots: { top: true, middle: true, bottom: true, right: true },
      interval: 3, closeClicks: 1, banners: [{ ...banner, id: crypto.randomUUID(), draft: true, expiresAt: "2035-01-01T00:00:00Z" }] });
    expect(adStatus(ads, ads.banners[0]!, 0)).toBe("draft");
  });
});
