import { describe, expect, it } from "vitest";
import { statsPageSize, statsPageWindow } from "./page-window";

describe("Statistics display pagination over the fixed service pages", () => {
  it("accepts only the three UI sizes", () => {
    expect(["10", "25", "50", "100", ["25"], undefined].map(statsPageSize)).toEqual([10, 25, 50, 10, 10, 10]);
  });

  it("can start partway through a service page", () => {
    expect(statsPageWindow(100, "2", 10)).toMatchObject({ start: 11, end: 20, pages: [1], offset: 10 });
    expect(statsPageWindow(100, "2", 25)).toMatchObject({ start: 26, end: 50, pages: [2, 3], offset: 5 });
    expect(statsPageWindow(100, "2", 50)).toMatchObject({ start: 51, end: 100, pages: [3, 4, 5], offset: 10 });
  });

  it("clamps out-of-range pages and handles empty results", () => {
    expect(statsPageWindow(62, "99", 25)).toMatchObject({ current: 3, start: 51, end: 62, pages: [3, 4], offset: 10 });
    expect(statsPageWindow(0, "99", 50)).toMatchObject({ current: 1, start: 0, end: 0, pages: [1], offset: 0 });
  });
});
