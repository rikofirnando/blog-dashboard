import { it, expect } from "vitest";
import { cases, columns, sheet } from "./sheet";
it("exports ten complete, ordered cases and filtered rows", () => {
  expect(columns).toHaveLength(14);
  expect(cases).toHaveLength(10);
  cases.forEach((row, i) => {
    expect(row[0]).toBe("TC-REG-" + String(i + 1).padStart(3, "0"));
    expect(row).toHaveLength(14);
    expect(row.every(Boolean)).toBe(true);
  });
  expect(cases[5][10]).toBe("BUG-001");
  const lines = sheet(cases.slice(5), false).split("\n");
  expect(lines).toHaveLength(6);
  expect(lines[1].split("\t")).toEqual(cases[5]);
  expect(sheet(cases, true)).toMatch(/^\uFEFF"Test Case ID"/);
  expect(sheet([['a,"b"', "=1"]], true)).toContain('"a,""b""","\'=1"');
});
