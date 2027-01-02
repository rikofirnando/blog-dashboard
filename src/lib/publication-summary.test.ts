import { expect, it } from "vitest";
import { publicationSummary } from "./publication-summary";

it("membagi jumlah terbit hanya dengan banyaknya bulan aktif yang berbeda", () => {
  expect(publicationSummary([
    { day: "2026-12-29", count: 9 },
    { day: "2026-12-30", count: 4 },
  ])).toMatchObject({ total: 13, average: 13, busiest: { day: "2026-12-29", count: 9 } });
  expect(publicationSummary([
    { day: "2026-12-29", count: 3 },
    { day: "2027-12-29", count: 1 },
  ]).average).toBe(2);
  expect(publicationSummary([]).average).toBeNull();
});
