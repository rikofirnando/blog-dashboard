import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { Download, RefreshCw, Table } from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/surface";
import { adSlots, type AdBanner } from "@/lib/ads-input";
import { useDashboardEnglish } from "../language";
import { MetricCard } from "../ui/summary";
import {
  formatPerformanceDate, performanceCsv, performanceNumber, performancePercentSummary, performancePositions, performanceReport,
  type DailyPerformance, type PerformanceMetric,
} from "./performance-data";

const Trend = dynamic(() => import("./performance-charts").then(module => module.Trend), { ssr: false, loading: ChartSkeleton });
const Placements = dynamic(() => import("./performance-charts").then(module => module.Placements), { ssr: false, loading: ChartSkeleton });
const Share = dynamic(() => import("./performance-charts").then(module => module.Share), { ssr: false, loading: ChartSkeleton });
const metrics = ["views", "clicks", "ctr"] as const;
const englishSlots = { top: "Top", middle: "Middle", bottom: "Bottom", right: "Right" };

function ChartSkeleton() {
  return <div aria-hidden="true" className="ads-chart-height rounded-lg bg-ui-surface-2 motion-safe:animate-pulse" />;
}

type BannerOption = Pick<AdBanner, "id" | "name" | "position"> & { active: boolean };

export function BannerPerformance({ banners, version, tableBanner, refreshAction, filterTable }: {
  banners: BannerOption[]; version: number; tableBanner?: string; refreshAction: ReactNode; filterTable: (id: string) => void;
}) {
  const en = useDashboardEnglish();
  const params = useSearchParams();
  const dayParam = params.get("days");
  const days = dayParam === "30" || dayParam === "90" ? dayParam : "7";
  const position = performancePositions.find(value => value === params.get("position"));
  const available = banners.filter(banner => !position || banner.position === position);
  const bannerId = available.find(banner => banner.id === params.get("bannerId"))?.id;
  const [metric, setMetric] = useState<PerformanceMetric>("views");
  const [showData, setShowData] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ key: string; report: DailyPerformance | null; lastReport?: DailyPerformance }>();
  const query = new URLSearchParams({ days, breakdown: "1" });
  if (position) query.set("position", position);
  if (bannerId) query.set("bannerId", bannerId);
  const url = "/api/admin/ads?" + query;
  const key = `${url}:${version}:${attempt}`;

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(url, { cache: "no-store", signal: controller.signal });
        if (!response.ok) throw new Error("Ads report unavailable");
        const report: DailyPerformance = await response.json();
        if (!controller.signal.aborted) setResult({ key, report });
      } catch {
        if (!controller.signal.aborted) setResult(previous => ({ key, report: null, lastReport: previous?.report ?? previous?.lastReport }));
      }
    }
    void load();
    return () => controller.abort();
  }, [key, url]);

  function updateFilter(name: "days" | "position" | "bannerId", value: string) {
    const next = new URLSearchParams(window.location.search);
    if (value) next.set(name, value);
    else next.delete(name);
    if (name === "position" && !banners.some(banner => banner.id === bannerId && (!value || banner.position === value))) next.delete("bannerId");
    window.history.pushState(null, "", "?" + next.toString());
  }

  const data = result?.key === key ? result.report : undefined;
  const chartData = result?.report ?? result?.lastReport;
  const chartReport = useMemo(() => chartData ? performanceReport(chartData) : null, [chartData]);
  const report = data ? chartReport : null;
  const labels = { views: en ? "Impressions" : "Tayangan", clicks: en ? "Clicks" : "Klik", ctr: "CTR" };
  const slots = en ? englishSlots : adSlots;
  const active = available.filter(banner => banner.active && (!bannerId || banner.id === bannerId)).length;
  const recorded = Boolean(report?.daily.some(row => row.views !== null));
  const hasActivity = Boolean(chartReport && (chartReport.totals.views || chartReport.totals.clicks));
  const shareReason = !chartReport || chartReport.totals.views < 30
    ? en ? "At least 30 impressions are needed." : "Perlu minimal 30 tayangan."
    : chartReport.positions.filter(row => row.views > 0).length < 2
      ? en ? "At least two placements need impressions." : "Perlu minimal dua posisi dengan tayangan."
      : null;
  const sectionNames = {
    daily: en ? "Daily trend" : "Tren harian",
    ranking: en ? "Banner ranking" : "Peringkat banner",
    positions: en ? "By placement" : "Perbandingan posisi",
    share: en ? "Impression share by placement" : "Porsi tayangan per posisi",
  };
  const value = (name: PerformanceMetric, amount: number | null) => amount === null ? "—" : performanceNumber(name, amount);
  const summaryValue = (name: PerformanceMetric, amount: number | null) =>
    name === "ctr" && amount !== null ? performancePercentSummary(amount) : value(name, amount);
  const counts = (row: Record<PerformanceMetric, number | null>) => metrics.map(name => value(name, row[name]));
  const columns = metrics.map(name => labels[name]);
  const slotColumn = en ? "Placement" : "Posisi";
  const tables = report ? [
    { name: sectionNames.daily, header: [en ? "Date" : "Tanggal", ...columns], rows: report.daily.map(row => [
      formatPerformanceDate(row.date) + (row.partial ? (en ? " (partial)" : " (parsial)") : ""), ...counts(row),
    ]) },
    { name: sectionNames.ranking, header: ["Banner", slotColumn, ...columns],
      rows: report.ranking.map(row => [row.name, slots[row.position], ...counts(row)]) },
    { name: sectionNames.positions, header: [slotColumn, ...columns],
      rows: report.positions.map(row => [slots[row.position], ...counts(row)]) },
    ...(!shareReason ? [{
      name: sectionNames.share, header: [slotColumn, labels.views, en ? "Share" : "Porsi"],
      rows: report.positions.filter(row => row.views > 0).map(row => [
        slots[row.position], value("views", row.views), value("ctr", row.views / report.totals.views),
      ]),
    }] : []),
  ] : [];

  function download() {
    const csv = performanceCsv(tables.flatMap(({ name, header, rows }) => [[name], header, ...rows, []]));
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `performa-banner-${days}-hari.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const selectClass = "min-h-11 w-full min-w-0 rounded-lg border border-ui-border-input bg-card px-2 text-sm text-ui-text";
  return <Card aria-labelledby="ads-performance-title" data-testid="ads-performance-card" className="ads-performance min-w-0 space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 id="ads-performance-title" className="font-display text-xl font-semibold">{en ? "Banner performance" : "Performa banner"}</h2>
      {refreshAction}
    </div>
    <div className="ads-performance-filters grid gap-2 sm:gap-3">
      <label className="min-w-0 space-y-1 text-xs font-semibold">{en ? "Period" : "Periode"}
        <select className={selectClass} value={days} onChange={event => updateFilter("days", event.target.value)} data-testid="ads-performance-period-select">
          {["7", "30", "90"].map(day => <option key={day} value={day}>{day} {en ? "days" : "hari"}</option>)}
        </select>
      </label>
      <label className="min-w-0 space-y-1 text-xs font-semibold">{slotColumn}
        <select className={selectClass} value={position ?? ""} onChange={event => updateFilter("position", event.target.value)} data-testid="ads-performance-position-select">
          <option value="">{en ? "All" : "Semua"}</option>
          {performancePositions.map(slot => <option value={slot} key={slot}>{slots[slot]}</option>)}
        </select>
      </label>
      <label className="min-w-0 space-y-1 text-xs font-semibold">Banner
        <select className={selectClass} value={bannerId ?? ""} onChange={event => updateFilter("bannerId", event.target.value)} data-testid="ads-performance-banner-select">
          <option value="">{en ? "All" : "Semua"}</option>
          {available.map(banner => <option value={banner.id} key={banner.id}>{banner.name}</option>)}
        </select>
      </label>
    </div>
    {data === undefined && <div role="status" data-testid="ads-performance-loading-state">
      <span className="sr-only">{en ? "Loading banner performance…" : "Memuat performa banner…"}</span>
      {!chartReport && <ChartSkeleton />}
    </div>}
    {data === null && <div className="flex flex-wrap items-center gap-3">
      <p role="alert">{en ? "Banner performance could not be loaded." : "Performa banner gagal dimuat."}</p>
      <Button variant="outline" onClick={() => setAttempt(attempt + 1)} data-testid="ads-performance-retry-button">
        <RefreshCw size={16} aria-hidden="true" />{en ? "Try again" : "Coba lagi"}
      </Button>
    </div>}
    {chartData && chartReport && data !== null && <div className={data ? "space-y-5" : "invisible space-y-5"}>
      {chartData.startDate ? <p className="text-sm text-muted">
        {en ? "Recording started" : "Data dicatat sejak"} {formatPerformanceDate(chartData.startDate)}
      </p> : <p role="status" className="rounded-lg border border-rule p-4 text-sm text-muted" data-testid="ads-performance-recording-status">
        {en ? "Daily recording is unavailable. Check that the ad statistics database migration has been applied. Lifetime totals are still shown in the banner table."
          : "Pencatatan harian belum tersedia. Periksa apakah migrasi statistik iklan sudah dijalankan. Total kumulatif tetap ditampilkan di tabel banner."}
      </p>}
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-4 sm:gap-3">
        <MetricCard label={en ? "Active banners" : "Banner aktif"} value={value("views", active)}
          context={en ? "Currently serving" : "Sedang tayang"} />
        {metrics.map(name => {
          const previous = chartReport.previous?.[name];
          return <MetricCard key={name} label={labels[name]} value={summaryValue(name, recorded ? chartReport.totals[name] : null)}
            context={<>
              {previous !== undefined && <span className="block">{en ? "Previous" : "Sebelumnya"}: {summaryValue(name, previous)}</span>}
              {name === "ctr" && recorded && chartReport.totals.views < 100 && <span className="block">{en ? "Limited data" : "Data masih sedikit"}</span>}
            </>} />;
        })}
      </div>
    </div>}
    {data && recorded && !hasActivity && <p data-testid="ads-performance-empty-state" className="rounded-lg border border-dashed border-rule p-4 text-sm text-muted">
        {en ? "No impressions or clicks in this selection yet. Daily statistics don't include activity before recording started."
          : "Belum ada tayangan atau klik pada pilihan ini. Statistik harian tidak mencakup aktivitas sebelum pencatatan dimulai."}
    </p>}
    {chartReport && hasActivity && data !== null && <div className="min-w-0 space-y-5" aria-busy={data === undefined} inert={data === undefined}>
      <section aria-labelledby="ads-performance-trend">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h3 id="ads-performance-trend" className="text-base font-semibold">{sectionNames.daily}</h3>
          <div className="flex flex-wrap gap-1" role="group" aria-label={en ? "Trend metric" : "Metrik tren"}>
            {metrics.map(name => <Button key={name} variant={metric === name ? "default" : "ghost"} className="min-h-11 px-2.5"
              aria-pressed={metric === name} onClick={() => setMetric(name)} data-testid={`ads-performance-${name}-button`}>{labels[name]}</Button>)}
          </div>
        </div>
        <Trend report={chartReport} metric={metric} label={labels[metric]} lowData={en ? "Limited data" : "Data masih sedikit"} />
      </section>
      <section aria-labelledby="ads-performance-ranking" className="border-t border-rule pt-4">
        <h3 id="ads-performance-ranking" className="text-base font-semibold">{sectionNames.ranking} · {labels.views}</h3>
        <ol className="ads-chart-height ads-performance-ranking mt-2 grid gap-0.5"
          data-testid="ads-performance-ranking-chart">
          {chartReport.ranking.map((row, index) => <li className="min-w-0" key={row.id}>
            <button type="button" onClick={() => filterTable(row.id)} aria-pressed={tableBanner === row.id}
              title={`${row.name} · ${slots[row.position]} · ${value("views", row.views)} ${labels.views}`}
              className="ads-performance-rank grid size-full min-w-0 items-center gap-2 rounded px-1 text-left text-xs hover:bg-ui-surface-2 aria-pressed:bg-ui-surface-2">
              <span className="truncate">{index + 1}. {row.name} · {slots[row.position]}</span>
              <span aria-hidden="true" className="h-2 rounded bg-ui-surface-2">
                <span className="ads-performance-rank-fill block h-full rounded bg-ui-primary" style={{ width: `${chartReport.ranking[0].views ? row.views / chartReport.ranking[0].views * 100 : 0}%` }} />
              </span>
              <span className="text-right tabular-nums" style={{ minWidth: `${value("views", chartReport.ranking[0].views).length}ch` }}>{value("views", row.views)}</span>
            </button>
          </li>)}
        </ol>
      </section>
      <div className="grid gap-5 border-t border-rule pt-4 xl:grid-cols-2">
        <section aria-labelledby="ads-performance-positions" className="min-w-0">
          <h3 id="ads-performance-positions" className="mb-2 text-base font-semibold">{sectionNames.positions} · {labels.views}</h3>
          <Placements report={chartReport} labels={slots} views={labels.views} />
        </section>
        <section aria-labelledby="ads-performance-share" className="min-w-0">
          <h3 id="ads-performance-share" className="mb-2 text-base font-semibold">{sectionNames.share}</h3>
          {shareReason ? <p className="text-sm text-muted">{shareReason}</p>
            : <Share report={chartReport} labels={slots} views={labels.views} />}
        </section>
      </div>
    </div>}
    {data && report && <>
      {recorded && <>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" aria-expanded={showData} aria-controls="ads-performance-data" onClick={() => setShowData(!showData)}
            data-testid="ads-performance-data-button">
            <Table size={16} aria-hidden="true" />{showData ? (en ? "Hide data" : "Sembunyikan data") : (en ? "View data" : "Lihat data")}
          </Button>
          <Button variant="outline" onClick={download} data-testid="ads-performance-csv-button">
            <Download size={16} aria-hidden="true" />{en ? "Download CSV" : "Unduh CSV"}
          </Button>
        </div>
        <div id="ads-performance-data" hidden={!showData} className="space-y-4">
          {showData && tables.map(({ name, header, rows }) => <table key={name} className="w-full table-fixed border-collapse text-xs sm:text-sm">
            <caption className="py-2 text-left font-semibold">{name}</caption>
            <thead><tr className="bg-ui-surface-2">{header.map((column, index) =>
              <th key={column} scope="col" className={`p-1.5 [overflow-wrap:anywhere] ${index === 0 ? "ads-performance-data-label text-left" : "text-right"}`}>{column}</th>)}</tr></thead>
            <tbody>{rows.map((row, index) => <tr key={index} className="border-b border-rule">
              {row.map((cell, column) => column === 0
                ? <th key={column} scope="row" className="p-1.5 text-left font-medium [overflow-wrap:anywhere]">{cell}</th>
                : <td key={column} className="p-1.5 text-right tabular-nums [overflow-wrap:anywhere]">{cell}</td>)}
            </tr>)}</tbody>
          </table>)}
        </div>
      </>}
    </>}
  </Card>;
}
