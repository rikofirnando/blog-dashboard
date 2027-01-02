"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Download, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { SingleSelect } from "@/components/ui/single-select";
import { Card } from "@/components/ui/surface";
import { precedingRange, statsRanges } from "@/lib/stats-range";
import type { publicationReport, resolveStatsFilter } from "@/server/services/publication-stats";
import { useDashboardEnglish } from "../language";
import { ChartCard, ChartSkeleton } from "../ui/charts/chart-card";
import { chartNumber, rankedCategories } from "../ui/charts/chart-data";

const TrendChart = dynamic(() => import("../ui/charts/recharts").then(module => module.TrendChart), { ssr: false, loading: ChartSkeleton });
const BarRank = dynamic(() => import("../ui/charts/recharts").then(module => module.BarRank), { ssr: false, loading: ChartSkeleton });
const DonutShare = dynamic(() => import("../ui/charts/recharts").then(module => module.DonutShare), { ssr: false, loading: ChartSkeleton });
const CalendarHeat = dynamic(() => import("../ui/charts/heatmaps").then(module => module.CalendarHeat), { ssr: false, loading: ChartSkeleton });
const HourHeat = dynamic(() => import("../ui/charts/heatmaps").then(module => module.HourHeat), { ssr: false, loading: ChartSkeleton });

type Report = Awaited<ReturnType<typeof publicationReport>>;
type Filter = ReturnType<typeof resolveStatsFilter>;
type Metric = "views" | "readers" | "published";
const dayFull = new Intl.DateTimeFormat("id-ID", { dateStyle: "long", timeZone: "UTC" });
const dayShort = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", timeZone: "UTC" });
const monthFormat = new Intl.DateTimeFormat("id-ID", { month: "short", year: "2-digit", timeZone: "UTC" });
const dateFor = (day: string) => new Date(day + "T00:00:00Z");
const control = "min-h-10 rounded-lg";
const statusColors = {
  published: "var(--color-success)", scheduled: "var(--color-info)",
  draft: "var(--ui-neutral)", archived: "var(--ui-neutral)",
};
const detailKeys = ["article", "detailCategory", "detailStatus", "bucket", "publishedIn", "hour"] as const;
type DetailKey = typeof detailKeys[number];
const textInput = "min-h-10 rounded-lg border border-rule bg-card px-2 focus-visible:outline-focus";

function CountUp({ value }: { value: number }) {
  const [count, setCount] = useState<number | null>(null);
  const [firstValue] = useState(value);
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reduce.matches) return;
    const start = performance.now();
    let frame = 0;
    function tick(now: number) {
      const progress = Math.min(1, (now - start) / 500);
      setCount((1 - (1 - progress) ** 3) * firstValue);
      if (progress < 1) frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    const stop = () => { if (reduce.matches) { cancelAnimationFrame(frame); setCount(null); } };
    reduce.addEventListener("change", stop);
    return () => { cancelAnimationFrame(frame); reduce.removeEventListener("change", stop); };
  }, [firstValue]);
  const shown = value === firstValue && count !== null && Number.isInteger(value) ? Math.round(count)
    : value === firstValue ? count ?? value : value;
  return <><span className="sr-only">{chartNumber.format(value)}</span><span aria-hidden>{chartNumber.format(shown)}</span></>;
}

export function PublicationStats({ report, today, filter, children }: {
  report: Report | null; today: string; filter: Filter; children: ReactNode;
}) {
  const en = useDashboardEnglish();
  const t = (id: string, english: string) => en ? english : id;
  const metrics = { views: t("Tayangan", "Views"), readers: t("Pembaca", "Readers"), published: t("Artikel terbit", "Published articles") };
  const statuses = { published: t("Terbit", "Published"), scheduled: t("Terjadwal", "Scheduled"),
    draft: t("Draf", "Draft"), archived: t("Arsip", "Archived") };
  const [metric, setMetric] = useState<Metric>(filter.metric === "posts" ? "published" : filter.metric ?? "views");
  const [kind, setKind] = useState<"line" | "area" | "bar">("line");
  const [calendarMetric, setCalendarMetric] = useState<"views" | "published">("published");
  const [showPrevious, setShowPrevious] = useState(true);
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const [custom, setCustom] = useState(filter.range === "custom" || Boolean(filter.year || filter.month));
  const searchTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(searchTimer.current), []);

  function change(values: Filter, global = false) {
    const params = new URLSearchParams(window.location.search);
    params.delete("page");
    if (global) for (const key of detailKeys) params.delete(key);
    for (const [key, value] of Object.entries(values)) {
      if (value) params.set(key, value);
      else params.delete(key);
    }
    const query = params.toString();
    startTransition(() => router.replace(query ? "/admin/stats?" + query : "/admin/stats", { scroll: false }));
  }

  function choose(key: DetailKey, value: string) {
    const cleared = Object.fromEntries(detailKeys.map(item => [item, undefined]));
    change({ ...cleared, [key]: filter[key] === value ? undefined : value });
  }

  const retry = () => startTransition(() => router.refresh());
  const missing = (since?: string | null) => since ? t(`Data dicatat sejak ${dayFull.format(dateFor(since))}.`,
    `Data recorded since ${dayFull.format(dateFor(since))}.`) : t("Pencatatan data belum dimulai.", "No data has been recorded yet.");
  const noMatches = t("Tidak ada data untuk filter ini.", "No data for these filters.");
  const uncovered = (range: Report["actual"], since?: string | null) => !since || range.to < since;
  const noTraffic = report && uncovered(report.actual, report.visitsSince);
  const noPublications = report && uncovered(report.actual, report.postsSince);
  const views = report && !noTraffic ? report.current.views : null;
  const readers = report && !noTraffic ? report.current.readers : null;
  const published = report && !noPublications ? report.current.published : null;
  const avg = views !== null && published ? Number((views / published).toFixed(2)) : null;
  const avgPrior = report?.prior.published && report.prior.views !== null
    ? Number((report.prior.views / report.prior.published).toFixed(2)) : null;
  const priorAvailable = report?.prior[metric] != null;
  const comparison = showPrevious && priorAvailable;
  const previousLabel = t("Periode sebelumnya", "Previous period");
  const trendRows = useMemo(() => {
    if (!report || report.trendUnavailable[metric]) return undefined;
    const since = metric === "published" ? report.postsSince : report.visitsSince;
    if (!since || (!report.trendHasRows[metric] && !comparison)) return [];
    return report.trend.map((row, index) => {
      return {
        id: row.from, label: report.resolution === "month" ? monthFormat.format(dateFor(row.from)) : dayShort.format(dateFor(row.from)),
        value: row.to >= since ? row[metric] : null, previous: comparison ? report.previous[index]?.[metric] ?? null : undefined,
      };
    }).filter(row => row.value !== null);
  }, [report, metric, comparison]);
  const popular = report?.popular?.map(row => ({ id: row.id, label: row.label, value: row.count }));
  const shares = report?.shares && rankedCategories(report.shares, t("Tanpa kategori", "Uncategorized"), t("Lainnya", "Other"));
  const statusRows = report?.statuses && (Object.keys(statuses) as (keyof typeof statuses)[])
    .filter(id => !filter.status || filter.status === id)
    .map(id => ({ id, label: statuses[id], value: report.statuses?.find(row => row.id === id)?.count ?? 0, color: statusColors[id] }));
  const calendarSince = report && (calendarMetric === "published" ? report.postsSince : report.visitsSince);
  const calendarSource = calendarMetric === "published" ? report?.calendarPosts : report?.calendarViews;
  const calendarCounts = new Map(calendarSource?.map(row => [row.day, row.count]));
  const calendarRows = report && calendarSource && statsRanges(report.calendar, "day").map(({ from }) => {
    const recorded = calendarCounts.get(from);
    const available = calendarSince && from >= calendarSince && (!filter.from || from >= filter.from) && (!filter.to || from <= filter.to)
      && (!filter.year || from.startsWith(filter.year)) && (!filter.month || from.slice(5, 7) === filter.month);
    return { id: from, label: dayFull.format(dateFor(from)), value: available ? recorded ?? 0 : null };
  });
  const days = en ? ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
    : ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"];
  const hourRows = report?.hourly && Array.from({ length: 168 }, (_, index) => {
    const weekday = Math.floor(index / 24) + 1;
    const hour = index % 24;
    const hh = String(hour).padStart(2, "0");
    return { id: `${weekday}-${hh}`, label: `${days[weekday - 1]}, ${hh}:00`,
      value: report.hourly!.rows.find(row => row.weekday === weekday && row.hour === hour)?.count ?? 0 };
  });
  const filters = [
    ["7", t("7 hari", "7 days")], ["30", t("30 hari", "30 days")], ["90", t("90 hari", "90 days")],
    ["month", t("Bulan ini", "This month")], ["year", t("Tahun ini", "This year")], ["all", t("Semua", "All time")],
  ] as const;
  const selectionLabels: Partial<Record<DetailKey, string>> = {
    article: popular?.find(row => row.id === filter.article)?.label ?? t("Artikel terpilih", "Selected article"),
    detailCategory: shares?.find(row => row.id === filter.detailCategory)?.label ?? t("Kategori terpilih", "Selected category"),
    detailStatus: filter.detailStatus && statuses[filter.detailStatus],
    bucket: filter.bucket, publishedIn: filter.publishedIn, hour: hourRows?.find(row => row.id === filter.hour)?.label,
  };
  const exportQuery = new URLSearchParams(filter);
  exportQuery.delete("page");
  const trendSince = report && (metric === "published" ? report.postsSince : report.visitsSince);
  const previousWindow = report && precedingRange(report.actual);
  const emptyTrend = report && uncovered(report.actual, trendSince) ? missing(trendSince) : !trendRows?.length ? noMatches : undefined;
  const emptyCalendar = report && uncovered(report.calendar, calendarSince) ? missing(calendarSince)
    : !calendarRows?.some(row => row.value !== null) ? noMatches : undefined;
  const emptyHour = report?.hourly && uncovered(report.actual, report.hourly.since) ? missing(report.hourly.since) : undefined;
  const publishedName = metrics.published;
  const selectionClass = "aria-pressed:border-accent aria-pressed:text-accent aria-pressed:bg-[var(--color-hover)]";

  return <div className="stats-dashboard min-w-0 space-y-4">
    <Card data-tour="stats-filters" className="flex min-w-0 flex-wrap items-end gap-3 p-3 sm:p-4">
      <div role="group" aria-label={t("Periode", "Period")} className="flex flex-wrap gap-1">
        {filters.map(([preset, label]) => <Button key={preset} variant="outline" className={`${control} ${selectionClass}`}
          aria-pressed={!custom && (filter.range ?? "all") === preset} onClick={() => {
            setCustom(false); change({ range: preset, from: undefined, to: undefined, year: undefined, month: undefined }, true);
          }}>{label}</Button>)}
        <Button variant="outline" aria-pressed={custom} className={`${control} ${selectionClass}`} onClick={() => setCustom(!custom)}>
          {t("Kustom", "Custom")}
        </Button>
      </div>
      {custom && <form className="flex flex-wrap items-end gap-2" onSubmit={event => {
        event.preventDefault();
        const fields = new FormData(event.currentTarget);
        const from = String(fields.get("from")), to = String(fields.get("to"));
        if (from > to) {
          const target = event.currentTarget.elements.namedItem("to") as HTMLInputElement;
          target.setCustomValidity(t("Tanggal akhir harus setelah tanggal awal.", "The end date must not precede the start date."));
          target.reportValidity();
          return;
        }
        change({ range: "custom", from, to, year: undefined, month: undefined }, true);
      }}>
        <label className="grid gap-1 text-xs">{t("Mulai", "From")}<input className={textInput} type="date" name="from" min="2000-01-01" max={today}
          defaultValue={filter.from ?? today} onInput={event => {
            const end = event.currentTarget.form?.elements.namedItem("to");
            if (end instanceof HTMLInputElement) end.setCustomValidity("");
          }} required /></label>
        <label className="grid gap-1 text-xs">{t("Sampai", "To")}<input className={textInput} type="date" name="to" min="2000-01-01" max={today}
          defaultValue={filter.to ?? today} onInput={event => event.currentTarget.setCustomValidity("")} required /></label>
        <Button type="submit" variant="outline" className={control}>{t("Terapkan", "Apply")}</Button>
      </form>}
      <label className="grid gap-1 text-xs">Status
        <SingleSelect variant="surface" value={filter.status ?? ""} onValueChange={value => change({ status: value as Filter["status"] }, true)}>
          <option value="">{t("Semua status", "All statuses")}</option>
          {Object.entries(statuses).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
        </SingleSelect>
      </label>
      <label className="grid min-w-0 gap-1 text-xs">{t("Kategori", "Category")}
        <SingleSelect variant="surface" value={filter.category ?? ""} onValueChange={value => change({ category: value }, true)}>
          <option value="">{t("Semua kategori", "All categories")}</option>
          <option value="uncategorized">{t("Tanpa kategori", "Uncategorized")}</option>
          {report?.categoryOptions.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
        </SingleSelect>
      </label>
    </Card>
    <div role="status" className="sr-only">{pending ? t("Memperbarui statistik…", "Updating statistics…") : ""}</div>
    <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-12">
      {([
        [metrics.views, views, report?.prior.views, "views", report?.visitsSince],
        [metrics.readers, readers, report?.prior.readers, "readers", report?.visitsSince],
        [publishedName, published, report?.prior.published, "published", report?.postsSince],
        [t("Rata-rata tayangan per artikel", "Average views per article"), avg, avgPrior, "average", undefined],
      ] as const).map(([label, value, prior, id, since], index) => {
        const delta = value !== null && prior != null ? value - prior : null;
        const Delta = delta !== null && delta < 0 ? ArrowDown : ArrowUp;
        return <div key={id} className="stats-enter min-w-0 sm:col-span-6 xl:col-span-3" style={{ animationDelay: `${index * 60}ms` }}>
          <ChartCard id={`stats-summary-${id}`} title={label} valueLabel={label} compact
            rows={report && (id === "average" ? report.current.views !== null && report.current.published !== null : report.current[id] !== null)
              ? [{ id, label, value, previous: prior }] : undefined} retry={retry}
            previousLabel={prior != null ? previousLabel : undefined}>
            <p className="font-display text-2xl font-bold tabular-nums">
              {value === null ? <span className="text-sm font-normal text-muted">{id === "average" ? "—" : missing(since)}</span> : <CountUp value={value} />}
            </p>
            {delta !== null && <p className="mt-1 flex items-center gap-1 text-xs tabular-nums text-muted">
              {delta !== 0 && <Delta size={13} aria-hidden />}{delta > 0 ? "+" : ""}{chartNumber.format(delta)} <span>· {previousLabel}</span>
            </p>}
          </ChartCard>
        </div>;
      })}
      <div className="stats-enter min-w-0 sm:col-span-12" style={{ animationDelay: "240ms" }}>
        <ChartCard id="stats-trend-chart" title={t("Tren", "Trend")} valueLabel={metrics[metric]} rows={trendRows}
          previousLabel={comparison ? previousLabel : undefined} empty={emptyTrend} retry={retry} tall
          note={<>{metric === "readers" && t("Pembaca unik dihitung per bucket; angka antarbucket tidak dijumlahkan.", "Unique readers are deduplicated per bucket; do not sum the buckets.")}
            {comparison && previousWindow && <span className="block">{previousLabel}: {dayFull.format(dateFor(previousWindow.from))} – {dayFull.format(dateFor(previousWindow.to))}</span>}</>}
          controls={<div className="flex flex-wrap items-center gap-2">
            <SingleSelect aria-label={t("Metrik tren", "Trend metric")} variant="surface" value={metric} onValueChange={value => setMetric(value as Metric)}>
              {Object.entries(metrics).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </SingleSelect>
            <SingleSelect aria-label={t("Jenis grafik", "Chart type")} variant="surface" value={kind} onValueChange={value => setKind(value as typeof kind)}>
              <option value="line">{t("Garis", "Line")}</option><option value="area">Area</option><option value="bar">{t("Batang", "Bar")}</option>
            </SingleSelect>
            {priorAvailable && <label className="inline-flex min-h-10 items-center gap-2 text-sm">
              <input type="checkbox" checked={showPrevious} onChange={event => setShowPrevious(event.currentTarget.checked)} />{previousLabel}
            </label>}
          </div>}>
          {trendRows && <TrendChart rows={trendRows} kind={kind} label={metrics[metric]} previousLabel={comparison ? previousLabel : undefined} />}
        </ChartCard>
      </div>
      <div className="stats-enter min-w-0 sm:col-span-12 xl:col-span-8" style={{ animationDelay: "300ms" }}>
        <ChartCard id="stats-popular-chart" title={t("Artikel terpopuler", "Most popular articles")} valueLabel={metrics.views} rows={popular}
          empty={noTraffic ? missing(report?.visitsSince) : !popular?.length ? noMatches : undefined} retry={retry}>
          {popular && <BarRank rows={popular} label={metrics.views} selected={filter.article} choose={id => choose("article", id)} />}
        </ChartCard>
      </div>
      <div className="stats-enter min-w-0 sm:col-span-12 xl:col-span-4" style={{ animationDelay: "360ms" }}>
        <ChartCard id="stats-category-chart" title={t("Porsi per kategori", "Share by category")} valueLabel={metrics.views} rows={shares ?? undefined}
          empty={noTraffic ? missing(report?.visitsSince) : !shares?.length ? noMatches : undefined} retry={retry}>
          {shares && <DonutShare rows={shares} label={metrics.views} singleAsNumber selected={filter.detailCategory} choose={id => choose("detailCategory", id)} />}
        </ChartCard>
      </div>
      <div className="stats-enter min-w-0 sm:col-span-12" style={{ animationDelay: "420ms" }}>
        <ChartCard id="stats-calendar-chart" title={t("Kalender aktivitas", "Activity calendar")} valueLabel={metrics[calendarMetric]}
          rows={calendarRows ?? undefined} empty={emptyCalendar} retry={retry}
          note={t("Maksimal 12 bulan hingga tanggal akhir filter; tanggal di luar cakupan ditandai redup.",
            "Up to 12 months ending on the filter end date; out-of-coverage dates are dimmed.")}
          controls={<SingleSelect aria-label={t("Metrik kalender", "Calendar metric")} variant="surface"
            value={calendarMetric} onValueChange={value => setCalendarMetric(value as typeof calendarMetric)}>
            <option value="published">{t("Publikasi", "Publications")}</option><option value="views">{metrics.views}</option>
          </SingleSelect>}>
          {calendarRows && <CalendarHeat rows={calendarRows} selected={calendarMetric === "views" ? filter.bucket : filter.publishedIn}
            choose={id => choose(calendarMetric === "views" ? "bucket" : "publishedIn", id)} />}
        </ChartCard>
      </div>
      <div className="stats-enter min-w-0 sm:col-span-12 xl:col-span-8" style={{ animationDelay: "480ms" }}>
        <ChartCard id="stats-reading-time-chart" title={t("Waktu baca", "Reading time")} valueLabel={metrics.views}
          rows={hourRows ?? undefined} empty={emptyHour} retry={retry}
          note={report?.hourly?.since && missing(report.hourly.since)}>
          {hourRows && <HourHeat rows={hourRows} selected={filter.hour} choose={id => choose("hour", id)} />}
        </ChartCard>
      </div>
      <div className="stats-enter min-w-0 sm:col-span-12 xl:col-span-4" style={{ animationDelay: "540ms" }}>
        <ChartCard id="stats-status-chart" title={t("Status artikel", "Article status")} valueLabel={t("Artikel", "Articles")} rows={statusRows ?? undefined}
          empty={!statusRows?.some(row => row.value) ? noMatches : undefined} retry={retry}>
          {statusRows && <DonutShare rows={statusRows} label={t("Artikel", "Articles")} selected={filter.detailStatus} choose={id => choose("detailStatus", id)} />}
        </ChartCard>
      </div>
      <Card id="stats-detail" data-tour="stats-detail" className="min-w-0 space-y-4 p-4 sm:col-span-12 sm:p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="stats-detail-title" className="font-display text-lg font-semibold">{t("Detail artikel", "Article details")}</h2>
          <div className="flex flex-wrap items-center gap-2">
            <input type="search" aria-label={t("Cari artikel", "Search articles")} placeholder={t("Cari artikel", "Search articles")}
              className={textInput} data-testid="stats-detail-search" maxLength={100} defaultValue={filter.q} onChange={event => {
                clearTimeout(searchTimer.current);
                const q = event.currentTarget.value;
                searchTimer.current = setTimeout(() => change({ q }), 300);
              }} />
            <Button asChild variant="outline"><a data-testid="stats-export-link" href={"/api/admin/stats/export?" + exportQuery}>
              <Download size={16} aria-hidden />{t("Unduh CSV", "Download CSV")}</a></Button>
          </div>
        </div>
        {detailKeys.map(key => filter[key] && <Button key={key} variant="outline" onClick={() => change({ [key]: undefined })}
          aria-label={t("Hapus filter", "Remove filter") + ": " + (selectionLabels[key] ?? filter[key])}>
          {selectionLabels[key] ?? filter[key]}<X size={14} aria-hidden />
        </Button>)}
        {filter.hour && <p className="text-xs text-muted">{t("Sel jam memilih artikel yang mendapat tayangan pada jam tersebut; angka tabel mengikuti periode global.",
          "An hour selects articles viewed in that slot; table counts use the global period.")}</p>}
        {children}
      </Card>
    </div>
  </div>;
}
