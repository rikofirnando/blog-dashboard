"use client";

import { SingleSelect } from "@/components/ui/single-select";
import { CalendarDays, ChartArea, ChartColumn, ChartLine, ChartPie, ChevronDown, Download, Eye, Files, RotateCcw, Search, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import type { z } from "zod";
import type { statsFilter } from "@/lib/stats-input";
import { useEffect, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/surface";
import type { publicationStats } from "@/server/services/publication-stats";
import { selectAlignedField } from "../client";
import { useDashboardEnglish } from "../language";
import { SegmentedTabs, TabPanel } from "../ui/animated-tabs";
import { Tooltip } from "../ui/feedback";
import { OverviewText } from "../overview-state";

const labels = {
  published: ["Terbit", "Published"], scheduled: ["Terjadwal", "Scheduled"],
  draft: ["Draf", "Draft"], archived: ["Arsip", "Archived"],
};
const pad = (value: number) => String(value).padStart(2, "0");
type Stats = Omit<Awaited<ReturnType<typeof publicationStats>>, "rows">;
type Filter = z.infer<typeof statsFilter>;
const chartIcons = { Bar: ChartColumn, Line: ChartLine, Area: ChartArea, "Donut/Pie": ChartPie, Heatmap: CalendarDays };
const chartTypes = Object.keys(chartIcons) as (keyof typeof chartIcons)[];
const control = "h-10 rounded-lg";
const selection = "aria-pressed:border-accent aria-pressed:bg-[var(--color-hover)] aria-pressed:text-accent";
type ChartType = keyof typeof chartIcons;
type Bucket = { key: string; label: string; count: number };

function Bars({ title, buckets, select, selected, unit }: {
  title: string; buckets: Bucket[]; select: (key: string) => void; selected: string; unit: string;
}) {
  const maximum = Math.max(1, ...buckets.map(({ count }) => count));
  return <div className="min-w-0 space-y-2">
    <h3 className="text-sm font-semibold">{title}</h3>
    <div className="flex gap-px pb-2 sm:gap-1">
      {buckets.map(({ key, label, count }) => <button key={key} type="button" aria-pressed={key === selected}
        aria-label={`${label}, ${count} ${unit}`} title={`${label} · ${count}`} onClick={() => select(key)}
        className="grid min-w-0 flex-1 grid-rows-[6rem_auto] items-end gap-1 rounded px-px text-xs sm:px-1 focus-visible:outline-focus aria-pressed:bg-[var(--color-hover)]">
        <span className="mx-auto block w-full max-w-10 rounded-t bg-accent" style={{ height: `max(2px, ${100 * count / maximum}%)`, opacity: count ? 0.9 : 0.2 }} />
        <span className="truncate">{label}</span>
      </button>)}
    </div>
  </div>;
}

function VisitChart({ buckets, type, selected, choose, offset, unit, en }: {
  buckets: Bucket[]; type: ChartType; selected: string; choose: (key: string) => void; offset: number; unit: string; en: boolean;
}) {
  const max = Math.max(1, ...buckets.map(({ count }) => count));
  const total = buckets.reduce((sum, { count }) => sum + count, 0);
  const locale = en ? "en-US" : "id-ID";
  const formatDate = new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" });
  if (!buckets.length) return <p className="text-sm text-muted">{en ? "No activity yet." : "Belum ada aktivitas."}</p>;
  const color = (index: number) => `var(--chart-series-${index % 6 + 1})`;
  if (type === "Bar") return <Bars title={`${unit} ${en ? "by period" : "per periode"}`} buckets={buckets} select={choose} selected={selected} unit={unit} />;
  if (type === "Donut/Pie") {
    const parts: (Bucket & { length: number; offset: number; color: string })[] = [];
    let offset = 0;
    for (const [index, bucket] of buckets.entries()) {
      if (!bucket.count) continue;
      const length = bucket.count / total * 100;
      parts.push({ ...bucket, length, offset, color: color(index) });
      offset += length;
    }
    return <div className="flex flex-wrap items-center gap-5">
      <div className="relative grid size-36 shrink-0 place-items-center">
        <svg viewBox="0 0 100 100" className="absolute inset-0 size-full" aria-hidden="true">
          <circle cx="50" cy="50" r="39" fill="none" stroke="var(--color-rule)" strokeWidth="18" />
          {parts.map(({ key, label, count, color, length, offset }) => {
            const gap = parts.length > 1 ? Math.min(.8, length / 2) : 0;
            return <circle key={key} cx="50" cy="50" r="39" fill="none" stroke={color}
              strokeWidth={selected === key ? 21 : 18} pathLength="100"
              strokeDasharray={`${length - gap} ${100 - length + gap}`} strokeDashoffset={-offset - gap / 2}
              transform="rotate(-90 50 50)" className="cursor-pointer hover:opacity-80" onClick={() => choose(key)}>
              <title>{label} · {count} {unit}</title>
            </circle>;
          })}
        </svg>
        <span className="pointer-events-none text-xl font-bold tabular-nums">{total.toLocaleString(locale)}</span>
      </div>
      <div className="grid max-h-52 min-w-0 basis-full grid-cols-2 gap-1 overflow-auto sm:basis-56 sm:flex-1 md:grid-cols-3">
        {buckets.map(({ key, count, label }, index) => <button type="button" key={key} aria-pressed={selected === key} onClick={() => choose(key)}
          className="flex items-center gap-2 rounded px-2 py-1 text-left text-xs [overflow-wrap:anywhere] hover:bg-[var(--color-hover)] focus-visible:outline-focus aria-pressed:bg-[var(--color-hover)]">
          <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ background: color(index) }} />{label} · {count}
        </button>)}
      </div>
    </div>;
  }
  if (type === "Heatmap") return <div className="grid grid-cols-7 gap-1.5 text-center text-xs">
    {(en ? ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] : ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"]).map((day) => <span key={day} className="text-muted">{day}</span>)}
    {Array.from({ length: offset }, (_, index) => <span key={index} />)}
    {buckets.map(({ key, label, count }) => {
      const level = Math.ceil(5 * count / max);
      return <button type="button" key={key} aria-pressed={selected === key}
        aria-label={`${formatDate.format(new Date(key))}, ${count} ${unit}`} title={`${formatDate.format(new Date(key))} · ${count}`}
        className="dashboard-heat-cell min-h-9 rounded-md border border-rule font-medium hover:border-accent aria-pressed:border-accent"
        data-heat-level={level} style={{ background: level ? `var(--chart-heat-${level})` : "var(--color-surface-muted)" }}
        onClick={() => choose(key)}>{label}</button>;
    })}
  </div>;

  const points = buckets.map(({ count }, index) => [100 * (index + .5) / buckets.length, 94 - count / max * 86]);
  const line = points.map((point) => point.join(",")).join(" ");
  return <div className="relative min-w-0">
    <div className="relative min-w-0 pl-14">
      <div className="absolute left-0 top-0 flex h-28 flex-col justify-between pr-2 text-xs text-muted">
        <span>{max.toLocaleString(locale)}</span><span>{Math.round(max / 2).toLocaleString(locale)}</span><span>0</span>
      </div>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-28 w-full pl-14 text-accent">
        {[24, 47, 70, 94].map((y) => <path key={y} d={`M0 ${y}H100`} stroke="var(--color-rule)" strokeWidth="1" vectorEffect="non-scaling-stroke" />)}
        {type === "Area" && <polygon points={`${points[0][0]},94 ${line} ${points.at(-1)![0]},94`} fill="currentColor" opacity=".2" />}
        <polyline points={line} fill="none" stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="flex">
        {buckets.map(({ key, label, count }, index) => <button key={key} type="button" aria-pressed={selected === key}
          aria-label={`${label}, ${count} ${unit}`} title={`${label} · ${count}`} onClick={() => choose(key)}
          className="relative flex h-36 min-w-0 flex-1 items-end justify-center rounded text-xs focus-visible:outline-focus hover:bg-[var(--color-hover)] aria-pressed:bg-[var(--color-hover)]">
          <span aria-hidden="true" className="absolute left-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent" style={{ top: `${points[index][1] * 1.12}px` }} />
          <span className="truncate">{label}</span>
        </button>)}
      </div>
    </div>
  </div>;
}

export function PublicationStats({ stats, currentYear, currentMonth, filter, children }: {
  stats: Stats; currentYear: string; currentMonth: string; filter: Filter; children: React.ReactNode;
}) {
  const en = useDashboardEnglish();
  const t = (id: string, english: string) => en ? english : id;
  const locale = en ? "en-US" : "id-ID";
  const monthFormat = new Intl.DateTimeFormat(locale, { month: "long", timeZone: "UTC" });
  const months = Array.from({ length: 12 }, (_, index) => monthFormat.format(new Date(Date.UTC(2024, index, 1))));
  const { year = "", month = "", status = "", bucket = "", metric = "views" } = filter;
  const years = [...new Set([currentYear, ...stats.years])].sort().reverse();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [type, setType] = useState<ChartType>("Bar");
  const [point, setPoint] = useState("");
  const [compositionSelection, setCompositionSelection] = useState("");
  const custom = useRef<HTMLDetailsElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  function change(values: Filter, resetSelection = false) {
    const params = new URLSearchParams(window.location.search);
    params.delete("page");
    if (resetSelection) { params.delete("bucket"); params.delete("publishedIn"); }
    for (const [key, value] of Object.entries(values)) {
      if (value) params.set(key, value);
      else params.delete(key);
    }
    const query = params.toString();
    startTransition(() => router.replace(query ? "/admin/stats?" + query : "/admin/stats", { scroll: false }));
  }

  const metrics = { views: t("Tayangan", "Views"), readers: t("Pembaca", "Readers"), posts: t("Postingan", "Posts") };
  const unit = metrics[metric];
  const preset = year === currentYear && month === currentMonth ? "month"
    : year === currentYear && !month ? "year" : !year && !month ? "all" : "custom";
  const chartLabels: Record<ChartType, string> = {
    Bar: t("Batang", "Bar"), Line: t("Garis", "Line"), Area: "Area",
    "Donut/Pie": t("Donat", "Donut"), Heatmap: t("Peta aktivitas", "Heatmap"),
  };
  const daily = new Map((metric === "posts" ? stats.activity : stats.trend).map(({ day, count }) => [day, count]));
  const latest = [...daily.keys()].sort().at(-1);
  const monthLabel = (key: string) => months[Number(key.slice(-2)) - 1];
  const selectedMonth = month || latest?.slice(5, 7) || currentMonth;
  const selectedYear = year || latest?.slice(0, 4) || currentYear;
  const calendar = (y: string, m: string) => {
    const prefix = y + "-" + m;
    const size = new Date(Date.UTC(Number(y), Number(m), 0)).getUTCDate();
    return { prefix, offset: (new Date(prefix + "-01").getUTCDay() + 6) % 7,
      buckets: Array.from({ length: size }, (_, i) => {
        const label = pad(i + 1);
        const key = prefix + "-" + label;
        return { key, label, count: daily.get(key) ?? 0 };
      }) };
  };
  const byYear = !year;
  const periods = byYear ? years.map((key) => ({ key, label: key, count: 0 }))
    : months.map((label, i) => ({ key: pad(i + 1), label: label.slice(0, 3), count: 0 }));
  for (const [day, count] of daily) {
    const entry = periods.find(({ key }) => key === (byYear ? day.slice(0, 4) : day.slice(5, 7)));
    if (entry) entry.count += count;
  }
  const detailMonth = calendar(selectedYear, selectedMonth);
  const visitBuckets = year && month ? detailMonth.buckets : metric === "readers"
    ? periods.map((entry) => ({ ...entry, count: stats.periodReaders.find(({ key }) => key === entry.key)?.count ?? 0 })) : periods;
  const composition = [...stats.composition].sort((a, b) => b.count - a.count || a.category.localeCompare(b.category))
    .map(({ category, count }) => ({
      key: category, label: /^(uncategorized|tanpa kategori)$/i.test(category.trim()) ? t("Tanpa kategori", "Uncategorized") : category, count,
    }));
  const activeDays = [...daily.keys()].sort();
  const calendarMonths = (year ? [year] : [...years].reverse()).flatMap((y) => (month ? [month] : months.map((_, i) => pad(i + 1)))
    .map((m) => calendar(y, m))).filter(({ prefix }) => year ||
      prefix >= (activeDays[0]?.slice(0, 7) ?? "") && prefix <= (latest?.slice(0, 7) ?? ""));
  const busiest = [...stats.activity].sort((a, b) => b.count - a.count || a.day.localeCompare(b.day))[0];
  const total = stats.activity.reduce((sum, row) => sum + row.count, 0);
  const monthCount = (year ? 1 : years.length) * (month ? 1 : 12);
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const formatDate = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" });
  const exportQuery = new URLSearchParams(filter);
  exportQuery.delete("page");

  function choose(key: string) {
    const value = key === (metric === "posts" ? filter.publishedIn : bucket) ? "" : key;
    change(metric === "posts" ? { publishedIn: value, bucket: "" } : { bucket: value, publishedIn: "" });
    document.getElementById("stats-detail")?.scrollIntoView({ block: "nearest" });
  }

  return <div className="min-w-0 space-y-6">
    <Card data-tour="stats-filters" className="sticky top-[var(--dashboard-topbar-height)] z-[5] flex min-w-0 flex-wrap items-end gap-x-2 gap-y-2 p-3 sm:gap-x-4 sm:p-4">
      <div role="group" aria-label={t("Periode", "Period")}
        className="relative grid w-full min-w-0 grid-cols-[auto_auto_auto_auto] gap-0.5 rounded-lg bg-[var(--color-surface-muted)] p-0.5 sm:flex sm:w-auto">
        {([
          ["month", t("Bulan ini", "This month"), currentYear, currentMonth],
          ["year", t("Tahun ini", "This year"), currentYear, ""],
          ["all", t("Semua", "All"), "", ""],
        ] as const).map(([id, label, nextYear, nextMonth]) => <Button key={id} variant="ghost"
          aria-pressed={preset === id} className={`${control} min-w-0 whitespace-nowrap border border-transparent px-1.5 sm:px-2.5 ${selection}`}
          onClick={() => {
            if (custom.current) custom.current.open = false;
            change({ year: nextYear, month: nextMonth }, true);
          }}>{label}</Button>)}
        <details ref={custom} className="min-w-0"
          onKeyDown={event => {
            if (event.key !== "Escape" || event.defaultPrevented || !event.currentTarget.open) return;
            event.currentTarget.open = false;
            event.currentTarget.querySelector("summary")?.focus();
          }}>
          <summary data-testid="stats-custom-toggle" className={`flex h-10 cursor-pointer list-none items-center justify-center gap-1 rounded-lg border px-1.5 text-sm font-semibold focus-visible:outline-focus [&::-webkit-details-marker]:hidden sm:px-2.5 ${preset === "custom" ? "border-accent bg-[var(--color-hover)] text-accent" : "border-transparent hover:text-accent"}`}>
            {t("Kustom", "Custom")}<ChevronDown size={16} aria-hidden="true" className="shrink-0 max-[360px]:hidden" />
          </summary>
          <div className="absolute inset-x-0 top-full z-10 mt-2 grid grid-cols-2 gap-4 rounded-lg border border-rule bg-card p-5 shadow-lg sm:left-auto sm:w-72">
            <label className="min-w-0 text-sm">
              <span className="mb-1.5 block font-medium">{t("Tahun", "Year")}</span>
              <SingleSelect variant="surface" data-testid="stats-year-select" className="block min-w-0"
                value={year} onValueChange={nextValue => change({ year: nextValue }, true)}>
                <option value="">{t("Semua tahun", "All years")}</option>{years.map(value => <option key={value}>{value}</option>)}
              </SingleSelect>
            </label>
            <label className="min-w-0 text-sm">
              <span className="mb-1.5 block font-medium">{t("Bulan", "Month")}</span>
              <SingleSelect variant="surface" data-testid="stats-month-select" className="block min-w-0"
                value={month} onValueChange={nextValue => change({ month: nextValue }, true)}>
                <option value="">{t("Semua bulan", "All months")}</option>
                {months.map((label, index) => <option key={label} value={pad(index + 1)}>{label}</option>)}
              </SingleSelect>
            </label>
          </div>
        </details>
      </div>
      <SingleSelect aria-label="Status" variant="surface" data-testid="stats-status-select" className="block min-w-0 max-w-full"
        value={status} onValueChange={nextValue => change({ status: nextValue as Filter["status"] }, true)}>
        <option value="">{t("Semua status", "All statuses")}</option>
        {Object.entries(labels).map(([value, label]) => <option key={value} value={value}>{label[en ? 1 : 0]}</option>)}
      </SingleSelect>
      <Button variant="ghost" data-testid="stats-reset-button" className={`${control} px-2`} onClick={() => {
        clearTimeout(timer.current);
        if (search.current) search.current.value = "";
        if (custom.current) custom.current.open = false;
        setPoint("");
        setCompositionSelection("");
        startTransition(() => router.replace("/admin/stats", { scroll: false }));
      }}><RotateCcw size={16} aria-hidden="true" />Reset</Button>
      <Button asChild variant="outline" className={`${control} ml-auto px-2 sm:px-3`}>
        <a data-testid="stats-export-link" href={"/api/admin/stats/export?" + exportQuery}><Download size={16} aria-hidden="true" />{t("Unduh CSV", "Export CSV")}</a>
      </Button>
    </Card>
    <div role="status" data-testid="stats-filter-status" className={pending ? "text-sm text-muted" : "sr-only"}>
      {pending ? <OverviewText id="Memperbarui statistik…" en="Updating statistics…" /> : null}
    </div>
    <div aria-busy={pending} className={`min-w-0 space-y-6 ${pending ? "opacity-70" : ""}`}>
      <div data-tour="stats-kpi" className="grid auto-rows-fr grid-cols-2 gap-6 sm:grid-cols-3 xl:grid-cols-5">
        {([
          [t("Total tayangan", "Total views"), number.format(stats.views), Eye],
          [t("Total pembaca", "Total readers"), number.format(stats.readers), Users],
          [t("Total postingan", "Total posts"), number.format(total), Files],
          [t("Rata-rata postingan per bulan", "Average posts per month"), number.format(total / monthCount), ChartColumn],
          [t("Tanggal paling produktif", "Most productive date"), busiest ? number.format(busiest.count) : "–", CalendarDays,
            busiest ? formatDate.format(new Date(busiest.day)) : undefined,
            busiest ? t("artikel", busiest.count === 1 ? "post" : "posts") : undefined],
        ] as const).map(([label, value, MetricIcon, note, countUnit]) => <Card key={label} className="min-w-0 p-5 sm:p-5">
          <dl className="flex h-full flex-col">
            <dt className="flex items-start gap-2 text-sm font-medium leading-snug text-muted">
              <MetricIcon size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-accent" />{label}
            </dt>
            <dd className="mt-auto pt-3">
              <span className="block text-2xl font-bold leading-none tabular-nums [overflow-wrap:anywhere]">
                {value}{countUnit && <span className="ml-1.5 text-xs font-medium text-muted">{countUnit}</span>}
              </span>
              <span className="mt-1.5 block min-h-4 text-xs text-muted">{note}</span>
            </dd>
          </dl>
        </Card>)}
      </div>
      <Card data-tour="stats-chart" className="min-w-0 space-y-4 p-5 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="font-display text-lg font-semibold">{type === "Donut/Pie"
            ? t("Komposisi per kategori", "Breakdown by category") : t("Aktivitas artikel", "Article activity")}</h2>
          <div data-testid="stats-metric-select" className="min-w-0 max-w-full [&_[role=tab]]:h-8 [&_[role=tab]]:min-h-0 max-sm:[&_[role=tab]]:px-2">
            <SegmentedTabs group="stats-metric" label={t("Metrik", "Metric")} value={metric}
              items={Object.entries(metrics).map(([id, label]) => ({
                id, label, onSelect: () => {
                  setPoint("");
                  change({ metric: id as Filter["metric"] }, true);
                },
              }))} />
          </div>
        </div>
        <div role="group" aria-label={t("Jenis grafik", "Chart type")} className="inline-flex max-w-full flex-wrap gap-0.5 rounded-lg border border-rule p-0.5">
          {chartTypes.map(name => {
            const ChartIcon = chartIcons[name];
            return <Tooltip key={name} label={chartLabels[name]}>
              <Button variant="ghost" className={`${control} w-10 border border-transparent p-0 ${selection}`} aria-label={chartLabels[name]}
                aria-pressed={type === name} onClick={() => { setType(name); setPoint(""); setCompositionSelection(""); }}>
                <ChartIcon size={16} aria-hidden="true" />
              </Button>
            </Tooltip>;
          })}
        </div>
        <TabPanel group="stats-metric" value={metric} busy={pending}>
          {type !== "Donut/Pie" && !daily.size && <p data-testid="stats-chart-empty" className="text-sm text-muted">
            <OverviewText id="Tidak ada aktivitas untuk filter ini." en="There is no activity for these filters." />
          </p>}
          <div role="group" aria-label={`${chartLabels[type]} · ${unit}`} onFocus={(event) => setPoint(event.target.getAttribute("aria-label") || event.target.getAttribute("title") || "")}
            onMouseOver={(event) => {
              const button = (event.target as HTMLElement).closest?.("button");
              if (button) setPoint(button.getAttribute("aria-label") || button.title || button.textContent || "");
            }}>
            {type === "Heatmap" ? <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {(calendarMonths.length ? calendarMonths : [detailMonth]).map(({ prefix, offset, buckets }) => <section key={prefix}>
                <h3 className="mb-2 text-sm font-semibold">{monthLabel(prefix)} {prefix.slice(0, 4)}</h3>
                <VisitChart buckets={buckets} type={type} selected={metric === "posts" ? filter.publishedIn ?? "" : bucket} choose={choose} offset={offset} unit={unit} en={en} />
              </section>)}
            </div> : <VisitChart buckets={type === "Donut/Pie" ? composition : visitBuckets} type={type}
              selected={type === "Donut/Pie" ? compositionSelection : metric === "posts" ? filter.publishedIn ?? "" : bucket}
              choose={type === "Donut/Pie" ? (key) => {
                const item = composition.find((part) => part.key === key);
                if (item) {
                  setCompositionSelection(item.key);
                  setPoint(`${item.label}, ${number.format(item.count)} ${unit}`);
                }
              } : choose} offset={0} unit={unit} en={en} />}
          </div>
          <p role="status" className="min-h-5 text-sm text-muted">{point}</p>
        </TabPanel>
      </Card>
      <Card data-tour="stats-detail" id="stats-detail" className="min-w-0 scroll-mt-48 space-y-4 p-5 sm:p-5">
        <div className="flex flex-wrap items-end gap-4">
          <h2 id="stats-detail-title" className="mr-auto self-center font-display text-lg font-semibold">{t("Detail artikel", "Article details")}</h2>
          <label className="min-w-0 basis-full text-sm sm:basis-48">
            <span className="mb-1.5 block font-medium">{t("Cari artikel", "Search articles")}</span>
            <span className="relative block">
              <Search size={16} aria-hidden="true" className="pointer-events-none absolute left-3 top-3 text-muted" />
              <input ref={search} type="search" className={`${selectAlignedField} w-full rounded-lg !pl-9`}
                data-testid="stats-detail-search" maxLength={100} defaultValue={filter.q}
                onChange={event => {
                  clearTimeout(timer.current);
                  const q = event.currentTarget.value;
                  timer.current = setTimeout(() => change({ q }), 300);
                }} />
            </span>
          </label>
          <label className="min-w-0 basis-full text-sm sm:basis-44">
            <span className="mb-1.5 block font-medium">{t("Urutkan", "Sort by")}</span>
            <SingleSelect variant="surface" data-testid="stats-sort-select" className="block min-w-0" value={filter.sort ?? "date"}
              onValueChange={nextValue => change({ sort: nextValue as Filter["sort"] })}>
              <option value="date">{t("Tanggal terbaru", "Newest first")}</option>
              <option value="date-asc">{t("Tanggal terlama", "Oldest first")}</option>
              <option value="views">{t("Tayangan terbanyak", "Most views")}</option>
              <option value="views-asc">{t("Tayangan tersedikit", "Fewest views")}</option>
              <option value="readers">{t("Pembaca terbanyak", "Most readers")}</option>
              <option value="readers-asc">{t("Pembaca tersedikit", "Fewest readers")}</option>
            </SingleSelect>
          </label>
        </div>
        {(bucket || filter.publishedIn) && <Button variant="outline" className={control}
          onClick={() => change({ bucket: "", publishedIn: "" })}>
          <RotateCcw size={16} aria-hidden="true" />{t("Bersihkan periode", "Clear period")} {bucket || filter.publishedIn}
        </Button>}
        {children}
      </Card>
    </div>
  </div>;
}
