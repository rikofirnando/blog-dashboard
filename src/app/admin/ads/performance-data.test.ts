import { describe, expect, it } from "vitest";
import { bannerPerformanceRows, performanceCsv, performanceReport, summarizePerformance } from "./performance-data";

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

it("shares recorded values across the trend, ranking, breakdown, and KPI without filling unknown days", () => {
  const report = performanceReport({
    startDate: "2026-12-29",
    daily: [
      { date: "2026-12-28", partial: false, counts: null },
      { date: "2026-12-29", partial: true, counts: { views: 40, clicks: 4 } },
      { date: "2026-12-30", partial: false, counts: { views: 0, clicks: 1 } },
    ],
    banners: [
      { id: "a", name: "A", position: "top", views: 25, clicks: 3 },
      { id: "b", name: "B", position: "right", views: 15, clicks: 2 },
    ],
    previous: null,
  });
  expect(report.daily.map(({ views, clicks, ctr }) => [views, clicks, ctr]))
    .toEqual([[null, null, null], [40, 4, 0.1], [0, 1, 0]]);
  expect(report.ranking.map(({ id, views }) => [id, views])).toEqual([["a", 25], ["b", 15]]);
  expect(summarizePerformance(report.positions)).toEqual(report.totals);
  expect(report.totals).toEqual({ views: 40, clicks: 5, ctr: 0.125 });
  expect(report.previous).toBeNull();
});

it("quotes CSV fields and neutralizes spreadsheet formulas", () => {
  expect(performanceCsv([["=1+1", "+1", "-1", "@a", "  =1", 'A, "B"', -4]]))
    .toBe("\uFEFF\"'=1+1\",\"'+1\",\"'-1\",\"'@a\",\"'  =1\",\"A, \"\"B\"\"\",\"-4\"");
});
