"use client";

import { Component, useState, type ReactNode } from "react";
import { Download, RefreshCw, Table2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/surface";
import { useDashboardEnglish } from "../../language";
import { chartCsv, chartNumber, chartTable, type ChartRow } from "./chart-data";

class ChartBoundary extends Component<{ children: ReactNode; fallback: (retry: () => void) => ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    return this.state.failed ? this.props.fallback(() => this.setState({ failed: false })) : this.props.children;
  }
}

export function ChartSkeleton() {
  return <div aria-hidden className="h-full rounded-card bg-[var(--color-surface-muted)] motion-safe:animate-pulse" />;
}

export function ChartCard({ id, title, valueLabel, previousLabel, rows, controls, note, empty, retry, tall, compact, children }: {
  id: string; title: string; valueLabel: string; previousLabel?: string; rows?: ChartRow[];
  controls?: ReactNode; note?: ReactNode; empty?: string; retry?: () => void;
  tall?: boolean; compact?: boolean; children?: ReactNode;
}) {
  const en = useDashboardEnglish();
  const [tableOpen, setTableOpen] = useState(false);
  const table = chartTable(rows ?? [], en ? "Label" : "Nama / Periode", valueLabel, previousLabel);
  const showData = rows !== undefined;
  function download() {
    const url = URL.createObjectURL(new Blob([chartCsv(table)], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = id + ".csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function errorState(refresh: () => void) {
    return <div role="alert" className="grid h-full content-center justify-items-center gap-3 text-center text-sm text-muted">
      {en ? "Could not load this chart." : "Grafik ini gagal dimuat."}
      <Button variant="outline" onClick={refresh}><RefreshCw size={15} aria-hidden />{en ? "Retry" : "Coba lagi"}</Button>
    </div>;
  }
  return <Card data-testid={id} className="min-w-0 space-y-3 p-4 sm:p-5">
    <div className="flex flex-wrap items-start justify-between gap-2">
      <h2 className="font-display text-base font-semibold">{title}</h2>
      {showData && <div className="flex gap-1">
        <Button variant="ghost" className="size-9 p-0" aria-pressed={tableOpen} onClick={() => setTableOpen(!tableOpen)}
          title={en ? "View data" : "Lihat data"} aria-label={en ? "View data" : "Lihat data"}>
          <Table2 size={16} aria-hidden />
        </Button>
        <Button variant="ghost" className="size-9 p-0" onClick={download} title="CSV" aria-label={en ? "Download CSV" : "Unduh CSV"}>
          <Download size={16} aria-hidden />
        </Button>
      </div>}
    </div>
    {controls}
    <div className={compact ? "min-h-12" : tall ? "h-[220px] sm:h-[300px]" : "h-[220px] sm:h-[260px]"}>
      <div hidden={!tableOpen || !showData} className="h-full max-h-64 overflow-auto rounded border border-rule">
        {tableOpen && <table className="w-full text-left text-sm">
          <caption className="sr-only">{title}</caption>
          <thead className="sticky top-0 bg-card"><tr>{table.columns.map((column, index) =>
            <th key={column} scope="col" className={index ? "p-2 text-right" : "p-2"}>{column}</th>)}</tr></thead>
          <tbody>{!table.rows.length && <tr><td colSpan={table.columns.length} className="p-2 text-muted">{empty ?? "—"}</td></tr>}{table.rows.map(row => <tr key={row.id} className="border-t border-rule">{row.cells.map((value, index) =>
            <td key={index} className={index ? "p-2 text-right tabular-nums" : "p-2"}>
              {typeof value === "number" ? chartNumber.format(value) : value ?? "—"}</td>)}</tr>)}</tbody>
        </table>}
      </div>
      <div hidden={tableOpen && showData} className="h-full min-w-0">
        <ChartBoundary fallback={errorState}>
          {rows === undefined && retry ? errorState(retry) : empty
            ? <p className="grid h-full place-items-center text-center text-sm text-muted">{empty}</p> : children}
        </ChartBoundary>
      </div>
    </div>
    {note && <div className="text-xs text-muted">{note}</div>}
  </Card>;
}
