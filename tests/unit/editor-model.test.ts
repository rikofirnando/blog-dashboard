import { describe, expect, it } from "vitest";
import { documentStats, emptyArticle, localDate, manualPublicationDate, nextSaveDelay, publicationDate, publishIssue } from "../../src/app/admin/posts/editor/model";

describe("Model editor", () => {
  it("menunggu jeda tiga detik dengan tenggat 30 detik sejak perubahan pertama", () => {
    expect(nextSaveDelay(1000, 2800, 3000)).toBe(2800);
    expect(nextSaveDelay(1000, 30_000, 30_500)).toBe(500);
    expect(nextSaveDelay(1000, 30_900, 31_100)).toBe(0);
  });

  it("mengonversi waktu Jakarta tanpa bergantung zona waktu browser", () => {
    expect(publicationDate("2030-06-30T09:30")?.toISOString()).toBe("2030-06-30T02:30:00.000Z");
    expect(localDate("2030-06-30T02:30:00.000Z")).toBe("2030-06-30T09:30");
    expect(publicationDate("invalid")).toBeUndefined();
  });

  it("menerima kedua format tanggal manual dan menolak tanggal yang bergeser", () => {
    expect(manualPublicationDate("29/02/2028 08:25")).toBe("2028-02-29T08:25");
    expect(manualPublicationDate("2028-02-29 08:25")).toBe("2028-02-29T08:25");
    expect(manualPublicationDate("29/02/2027 08:25")).toBeUndefined();
    expect(manualPublicationDate("2028-02-29 24:00")).toBeUndefined();
  });

  it("menghitung kata tanpa memecah kata yang diformat dengan mark", () => {
    const contentJson = { type: "doc", content: [{ type: "paragraph", content: [
      { type: "text", text: "sea" }, { type: "text", text: "side", marks: [{ type: "bold" }] }, { type: "text", text: " biru 🌊" },
    ] }] };
    expect(documentStats(contentJson)).toMatchObject({ words: 3, characters: 14, minutes: 1 });
  });

  it("menolak gambar tanpa alt text dan jump break ganda", () => {
    const draft = { ...emptyArticle, categoryId: "category" };
    const image = { type: "resizableImage", attrs: { alt: "" } };
    expect(publishIssue({ ...draft, contentJson: { type: "doc", content: [image] } })).toMatch(/alt text/);
    expect(publishIssue({ ...draft, contentJson: { type: "doc", content: [
      { ...image, attrs: { decorative: true } },
    ] } })).toBeUndefined();
    expect(publishIssue({ ...draft, contentJson: { type: "doc", content: [{ type: "jumpBreak" }, { type: "jumpBreak" }] } })).toMatch(/maksimal satu/);
  });
});
