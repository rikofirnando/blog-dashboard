import { describe, expect, it } from "vitest";
import { calendarStart, precedingRange, resolutionFor, statsRanges } from "./stats-range";

describe("rentang Statistik WIB", () => {
  it("memilih resolusi dari jumlah hari inklusif, termasuk tahun kabisat", () => {
    expect(resolutionFor({ from: "2024-02-01", to: "2024-03-02" })).toBe("day");
    expect(resolutionFor({ from: "2024-02-01", to: "2024-03-03" })).toBe("week");
    expect(resolutionFor({ from: "2025-01-01", to: "2025-06-29" })).toBe("week");
    expect(resolutionFor({ from: "2025-01-01", to: "2025-06-30" })).toBe("month");
  });
  it("membatasi bucket terakhir tanpa tanggal tumpang tindih", () => {
    expect(statsRanges({ from: "2024-02-25", to: "2024-03-03" }, "week")).toEqual([
      { from: "2024-02-25", to: "2024-03-02" }, { from: "2024-03-03", to: "2024-03-03" },
    ]);
    expect(statsRanges({ from: "2024-02-25", to: "2024-03-03" }, "month")).toEqual([
      { from: "2024-02-25", to: "2024-02-29" }, { from: "2024-03-01", to: "2024-03-03" },
    ]);
    expect(precedingRange({ from: "2024-03-01", to: "2024-03-03" })).toEqual({ from: "2024-02-27", to: "2024-02-29" });
    expect(calendarStart("2024-02-29")).toBe("2023-03-01");
  });
});
