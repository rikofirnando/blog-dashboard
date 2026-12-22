import { expect, it } from "vitest";
import { dashboardDate, dashboardNumber, mediaSize } from "@/lib/dashboard-format";
import { calendarMonth, futureSlot, presetRange, wibRange } from "./dates";

const midnight = new Date("2025-12-31T17:00:00Z");
it("uses the Jakarta day across year boundaries and counts today", () => {
  expect(presetRange("week", midnight)).toEqual(["2025-12-26", "2026-01-01"]);
  expect(presetRange("month", midnight)).toEqual(["2025-12-03", "2026-01-01"]);
  expect(presetRange("year", midnight)).toEqual(["2026-01-01", "2026-01-01"]);
  expect(calendarMonth("2025-12", 1).id).toBe("2026-01");
  expect(calendarMonth("2024-02").days).toHaveLength(29);
});
it("includes both ends in WIB and distinguishes invalid from unrestricted ranges", () => {
  expect(wibRange("01/01/2026", "01/01/2026")).toEqual({ start: midnight, end: new Date("2026-01-01T16:59:59.999Z") });
  expect(wibRange("31/02/2026", "03/03/2026")).toBeUndefined();
  expect(wibRange("02/01/2026", "01/01/2026")).toBeUndefined();
  expect(wibRange("", "")).toBeNull();
});
it("accepts only valid future publication times", () => {
  expect(futureSlot("2026-01-01", "00.00", midnight)).toBeUndefined();
  expect(futureSlot("2026-01-01", "25.00", midnight)).toBeUndefined();
  expect(futureSlot("2026-01-01", "09.00", midnight)?.toISOString()).toBe("2026-01-01T02:00:00.000Z");
});
it("formats dashboard units", () => {
  expect(dashboardNumber.format(1250)).toBe("1.250");
  expect(mediaSize(829200)).toBe("829,2 kB");
  expect(dashboardDate(midnight)).toContain("00.00 WIB");
});
