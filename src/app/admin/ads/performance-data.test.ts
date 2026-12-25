import { describe, expect, it } from "vitest";
import { bannerPerformanceRows, summarizePerformance } from "./performance-data";

describe("banner performance snapshot", () => {
  it("counts every main-table row regardless of status, but excludes trash and stale counters", () => {
    const banners = [
      { id: "a", enabled: true }, { id: "b", enabled: false },
      { id: "c", draft: true }, { id: "d", expiresAt: "2025-01-01" }, { id: "new" },
    ];
    const rows = bannerPerformanceRows(banners, {
      a: { views: 3, clicks: 1 }, b: { views: 4, clicks: 1 },
      c: { views: 2, clicks: 0 }, d: { views: 2, clicks: 0 },
      trash: { views: 100, clicks: 20 }, stale: { views: 5, clicks: 3 },
    });

    expect(rows.map(({ banner, views, clicks }) => [banner.id, views, clicks])).toEqual([
      ["a", 3, 1], ["b", 4, 1], ["c", 2, 0], ["d", 2, 0], ["new", 0, 0],
    ]);
    expect(summarizePerformance(rows)).toEqual({ views: 11, clicks: 2, ctr: 2 / 11 });
  });

  it("keeps clicks without views and returns zero CTR when no views were recorded", () => {
    const rows = bannerPerformanceRows([{ id: "a" }], { a: { views: 0, clicks: 1 } });
    expect(summarizePerformance(rows)).toEqual({ views: 0, clicks: 1, ctr: 0 });
    expect(summarizePerformance([])).toEqual({ views: 0, clicks: 0, ctr: 0 });
  });
});
