import { parse } from "csv-parse/sync";
import { expect, it } from "vitest";
import { chartCsv, chartTable, rankedCategories } from "./chart-data";

it("memakai angka grafik yang sama di tabel dan CSV, tanpa formula spreadsheet", () => {
  const rows = [{ id: "first", label: '=SUM("A1")', value: 41, previous: 18 },
    { id: "second", label: "+data", value: 0, previous: null },
    { id: "third", label: "-data", value: null, previous: null },
    { id: "fourth", label: "@data", value: 0, previous: null }];
  const table = chartTable(rows, "Tanggal", "Tayangan", "Sebelumnya");
  expect(table.rows.map(row => row.cells.slice(1))).toEqual(rows.map(row => [row.value, row.previous]));
  expect(parse(chartCsv(table), { bom: true })).toEqual([
    ["Tanggal", "Tayangan", "Sebelumnya"], ["'=SUM(\"A1\")", "41", "18"], ["'+data", "0", ""],
    ["'-data", "", ""], ["'@data", "0", ""],
  ]);
});

it("mempertahankan total donat dan warna kategori ketika peringkat berubah", () => {
  const categories = Array.from({ length: 6 }, (_, index) => ({ id: String(index), label: "Kategori " + index, count: 10 - index }));
  const ranked = rankedCategories(categories, "Tanpa kategori", "Lainnya");
  expect(ranked.map(row => row.value)).toEqual([10, 9, 8, 7, 11]);
  expect(rankedCategories([categories[1], categories[0]], "Tanpa kategori", "Lainnya")[1].color).toBe(ranked[0].color);
  expect(ranked.reduce((sum, row) => sum + (row.value ?? 0), 0)).toBe(categories.reduce((sum, row) => sum + row.count, 0));
});
