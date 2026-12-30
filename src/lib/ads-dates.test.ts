import { describe, expect, it } from "vitest";
import { jakartaDate, recentJakartaDates } from "./ads-dates";

describe("tanggal statistik iklan WIB", () => {
  it("berganti tepat pukul 00.00 WIB meski tanggal UTC belum berubah", () => {
    expect(jakartaDate(new Date("2026-12-31T16:59:59.999Z"))).toBe("2026-12-31");
    expect(jakartaDate(new Date("2026-12-31T17:00:00.000Z"))).toBe("2027-01-01");
  });

  it("menyusun 7 tanggal kalender termasuk hari berjalan", () => {
    expect(recentJakartaDates(new Date("2026-12-31T17:00:00Z"), 7)).toEqual([
      "2026-12-26", "2026-12-27", "2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01",
    ]);
  });
});
