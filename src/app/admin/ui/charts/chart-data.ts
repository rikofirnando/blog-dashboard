import { csvCell } from "@/lib/csv";

export type ChartRow = {
  id: string;
  label: string;
  value: number | null;
  previous?: number | null;
  color?: string;
};

export const chartNumber = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 });

export function chartTable(rows: ChartRow[], label: string, value: string, previous?: string) {
  return {
    columns: previous ? [label, value, previous] : [label, value],
    rows: rows.map(row => previous
      ? { id: row.id, cells: [row.label, row.value, row.previous ?? null] }
      : { id: row.id, cells: [row.label, row.value] }),
  };
}

export function chartCsv(table: ReturnType<typeof chartTable>) {
  return "\uFEFF" + [table.columns, ...table.rows.map(row => row.cells)]
    .map(cells => cells.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

export function categoryColor(name: string) {
  let hash = 0;
  for (const character of name.normalize("NFC").toLowerCase()) {
    hash = Math.imul(hash ^ character.codePointAt(0)!, 16777619);
  }
  return `var(--stats-category-${(hash >>> 0) % 4 + 1})`;
}

export function rankedCategories(rows: { id: string | null; label: string | null; count: number }[], uncategorized: string, other: string) {
  const top = rows.slice(0, 4);
  const ranked: ChartRow[] = top.map(row => ({
    id: row.id ?? "uncategorized", label: row.label ?? uncategorized, value: row.count,
    color: categoryColor(row.label ?? "uncategorized"),
  }));
  if (rows.length > 4) ranked.push({
    id: "other:" + ranked.map(row => row.id).join(","), label: other,
    value: rows.slice(4).reduce((sum, row) => sum + row.count, 0), color: "var(--ui-muted)",
  });
  return ranked;
}
