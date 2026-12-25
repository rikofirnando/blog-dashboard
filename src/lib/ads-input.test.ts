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

describe("Aksi Banner dan Tong Sampah", () => {
  const id = "b5ce27ee-1781-46d7-b66a-90e65394f646";
  it.each(["trash", "restore", "disable", "purge"])("membatasi seleksi %s ke 1–100 ID unik", action => {
    const parse = (ids: unknown[]) => adInput.safeParse({ action, ids, ...(action === "purge" && { confirmation: true }) }).success;
    expect(parse([id])).toBe(true);
    expect(parse([])).toBe(false);
    expect(parse([id, id])).toBe(false);
    expect(parse(["invalid"])).toBe(false);
    const ids = Array.from({ length: 101 }, () => crypto.randomUUID());
    expect(parse(ids.slice(0, 100))).toBe(true);
    expect(parse(ids)).toBe(false);
  });
  it("menolak penghapusan permanen tanpa konfirmasi eksplisit", () => {
    for (const confirmation of [undefined, false, "true"]) {
      expect(adInput.safeParse({ action: "purge", ids: [id], confirmation }).success).toBe(false);
    }
    expect(adInput.safeParse({ action: "purge", ids: [id], confirmation: true }).success).toBe(true);
  });
  it.each(["trash_all", "empty_trash"])("mewajibkan exact HAPUS untuk %s", action => {
    const revision = "a".repeat(64);
    for (const confirmation of [undefined, "hapus", " HAPUS", "HAPUS ", true]) {
      expect(adInput.safeParse({ action, confirmation, ...(action === "empty_trash" && { revision }) }).success).toBe(false);
    }
    expect(adInput.safeParse({ action, confirmation: "HAPUS", ...(action === "empty_trash" && { revision }) }).success).toBe(true);
    expect(adInput.safeParse({ action: "empty_trash", confirmation: "HAPUS", revision: "invalid" }).success).toBe(false);
  });
  it("hanya menerima tiga status dan menolak field sisipan", () => {
    for (const status of ["active", "disabled", "draft"]) {
      expect(adInput.safeParse({ action: "status", id, status }).success).toBe(true);
    }
    expect(adInput.safeParse({ action: "status", id, status: "expired" }).success).toBe(false);
    expect(adInput.safeParse({ action: "status", id, status: "active", deletedAt: null }).success).toBe(false);
    expect(adInput.safeParse({ action: "disable_all", ids: [id] }).success).toBe(false);
    expect(save({ deletedAt: null }).success).toBe(false);
  });
});
