import { describe, expect, it } from "vitest";
import { matchSelectOption } from "./single-select-dom";

const months = ["Semua Bulan", "Januari", "Juni", "Juli", "September"];

describe("single-select typeahead", () => {
  it("mempertahankan hasil saat awalan yang diketik menjadi lebih spesifik", () => {
    expect(matchSelectOption(months, 0, "ju")).toBe(2);
    expect(matchSelectOption(months, 2, "jun")).toBe(2);
    expect(matchSelectOption(months, 2, "jul")).toBe(3);
  });

  it("mengulangi navigasi huruf yang sama dan membungkus di akhir daftar", () => {
    expect(matchSelectOption(months, 1, "jj")).toBe(2);
    expect(matchSelectOption(months, 3, "jjj")).toBe(1);
    expect(matchSelectOption(months, 4, "s")).toBe(0);
  });

  it("tidak menggeser sorotan jika tidak ada kecocokan", () => {
    expect(matchSelectOption(months, 0, "zz")).toBe(-1);
    expect(matchSelectOption([], -1, "j")).toBe(-1);
    expect(matchSelectOption(months, -1, "")).toBe(-1);
  });
});
