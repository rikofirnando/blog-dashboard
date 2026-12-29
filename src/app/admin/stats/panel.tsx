"use client";

import { SingleSelect } from "@/components/ui/single-select";
import { useRouter } from "next/navigation";
import type { z } from "zod";
import type { statsFilter } from "@/lib/stats-input";
import { useEffect, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Card } from "@/components/ui/surface";
import type { publicationStats } from "@/server/services/publication-stats";
import { selectAlignedField } from "../client";
import { OverviewText } from "../overview-state";

const labels = { published: "Terbit", scheduled: "Terjadwal", draft: "Draf", archived: "Arsip" };
const monthFormat = new Intl.DateTimeFormat("id-ID", { month: "long", timeZone: "UTC" });
const dateFormat = new Intl.DateTimeFormat("id-ID", { dateStyle: "long", timeZone: "UTC" });
const months = Array.from({ length: 12 }, (_, index) => monthFormat.format(new Date(Date.UTC(2024, index, 1))));
const pad = (value: number) => String(value).padStart(2, "0");
export const statsDate = (value: string) => dateFormat.format(new Date(value));
type Stats = Omit<Awaited<ReturnType<typeof publicationStats>>, "rows">;
type Filter = z.infer<typeof statsFilter>;
const chartIcons = { Bar: "chart", Line: "chart", Area: "image", "Donut/Pie": "chart", Heatmap: "calendar" } as const;
const chartTypes = Object.keys(chartIcons) as (keyof typeof chartIcons)[];
type ChartType = keyof typeof chartIcons;
type Bucket = { key: string; label: string; count: number };

function Bars({ title, buckets, select, selected, unit = "artikel" }: {
  title: string; buckets: Bucket[]; select: (key: string) => void; selected: string; unit?: string;
}) {
  const maximum = Math.max(1, ...buckets.map(({ count }) => count));
  return <div className="min-w-0 space-y-2">
    <h3 className="text-sm font-semibold">{title}</h3>
    <div className="flex gap-1 overflow-x-auto pb-2">
      {buckets.map(({ key, label, count }) => <button key={key} type="button" aria-pressed={key === selected}
        aria-label={`${label}, ${count} ${unit}`} title={`${label} · ${count}`} onClick={() => select(key)}
        className="grid min-w-8 flex-1 grid-rows-[6rem_auto] items-end gap-1 rounded px-1 text-xs focus-visible:outline-focus aria-pressed:bg-[var(--color-hover)]">
        <span className="mx-auto block w-full max-w-10 rounded-t bg-accent" style={{ height: `max(2px, ${100 * count / maximum}%)`, opacity: count ? 0.9 : 0.2 }} />
        <span className="truncate">{label}</span>
      </button>)}
    </div>
  </div>;
}

function VisitChart({ buckets, type, selected, choose, offset, unit }: {
  buckets: Bucket[]; type: ChartType; selected: string; choose: (key: string) => void; offset: number; unit: string;
}) {
  const max = Math.max(1, ...buckets.map(({ count }) => count));
  const total = buckets.reduce((sum, { count }) => sum + count, 0);
  if (!buckets.length) return <p className="text-sm text-muted">Belum ada aktivitas.</p>;
  const color = (index: number) => `var(--chart-series-${index % 6 + 1})`;
  if (type === "Bar") return <Bars title={`${unit} per periode`} buckets={buckets} select={choose} selected={selected} unit={unit} />;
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
        <span className="pointer-events-none text-xl font-bold tabular-nums">{total.toLocaleString("id-ID")}</span>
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
    {["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"].map((day) => <span key={day} className="text-muted">{day}</span>)}
    {Array.from({ length: offset }, (_, index) => <span key={index} />)}
    {buckets.map(({ key, label, count }) => {
      const level = Math.ceil(5 * count / max);
      return <button type="button" key={key} aria-pressed={selected === key}
        aria-label={`${statsDate(key)}, ${count} ${unit}`} title={`${statsDate(key)} · ${count}`}
        className="dashboard-heat-cell min-h-9 rounded-md border border-rule font-medium hover:border-accent aria-pressed:border-accent"
        data-heat-level={level} style={{ background: level ? `var(--chart-heat-${level})` : "var(--color-surface-muted)" }}
        onClick={() => choose(key)}>{label}</button>;
    })}
  </div>;

  const points = buckets.map(({ count }, index) => [100 * (index + .5) / buckets.length, 94 - count / max * 86]);
  const line = points.map((point) => point.join(",")).join(" ");
  return <div className="relative overflow-x-auto">
    <div className="relative min-w-[18rem] pl-9">
      <div className="absolute left-0 top-0 flex h-28 flex-col justify-between pr-2 text-xs text-muted">
        <span>{max.toLocaleString("id-ID")}</span><span>{Math.round(max / 2).toLocaleString("id-ID")}</span><span>0</span>
      </div>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-28 w-full pl-9 text-accent">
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
  const { year = "", month = "", status = "", bucket = "", metric = "views" } = filter;
  const years = [...new Set([currentYear, ...stats.years])].sort().reverse();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [type, setType] = useState<ChartType>("Bar");
  const [point, setPoint] = useState("");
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
    startTransition(() => router.replace("/admin/stats?" + params, { scroll: false }));
  }

  const unit = { views: "views", readers: "pembaca", posts: "artikel" }[metric];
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
    .map(({ category, count }) => ({ key: category, label: category, count }));
  const activeDays = [...daily.keys()].sort();
  const calendarMonths = (year ? [year] : [...years].reverse()).flatMap((y) => (month ? [month] : months.map((_, i) => pad(i + 1)))
    .map((m) => calendar(y, m))).filter(({ prefix }) => year ||
      prefix >= (activeDays[0]?.slice(0, 7) ?? "") && prefix <= (latest?.slice(0, 7) ?? ""));
  const busiest = [...stats.activity].sort((a, b) => b.count - a.count || a.day.localeCompare(b.day))[0];
  const total = stats.activity.reduce((sum, row) => sum + row.count, 0);
  const monthCount = (year ? 1 : years.length) * (month ? 1 : 12);
  const number = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 });
  const exportQuery = new URLSearchParams(filter);
  exportQuery.delete("page");

  function choose(key: string) {
    const value = key === (metric === "posts" ? filter.publishedIn : bucket) ? "" : key;
    change(metric === "posts" ? { publishedIn: value, bucket: "" } : { bucket: value, publishedIn: "" });
    document.getElementById("stats-detail")?.scrollIntoView({ block: "nearest" });
  }

  return <div className="min-w-0 space-y-6 [&_button:not(.dashboard-heat-cell):not(.single-select-trigger)]:min-h-11">
    <Card data-tour="stats-filters" className="grid min-w-0 items-end gap-3 p-4 sm:grid-cols-3 sm:p-5 [&>label]:min-w-0 [&>label]:text-sm [&>label]:font-semibold">
      <label>Tahun<SingleSelect variant="surface" data-testid="stats-year-select" className="mt-1 block min-w-0" value={year} onValueChange={nextValue => change({ year: nextValue }, true)}>
        <option value="">Semua Tahun</option>{years.map((value) => <option key={value}>{value}</option>)}
      </SingleSelect></label>
      <label>Bulan<SingleSelect variant="surface" data-testid="stats-month-select" className="mt-1 block min-w-0" value={month} onValueChange={nextValue => change({ month: nextValue }, true)}>
        <option value="">Semua Bulan</option>{months.map((label, index) => <option key={label} value={pad(index + 1)}>{label}</option>)}
      </SingleSelect></label>
      <label>Status Artikel<SingleSelect variant="surface" data-testid="stats-status-select" className="mt-1 block min-w-0" value={status} onValueChange={nextValue => change({ status: nextValue as Filter["status"] }, true)}>
        <option value="">Semua</option>{Object.entries(labels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </SingleSelect></label>
      <div className="flex flex-wrap items-center gap-2 sm:col-span-3">
        <Button variant="outline" aria-pressed={year === currentYear && month === currentMonth} onClick={() => change({ year: currentYear, month: currentMonth }, true)}>Bulan Ini</Button>
        <Button variant="outline" aria-pressed={year === currentYear && !month} onClick={() => change({ year: currentYear, month: "" }, true)}>Tahun Ini</Button>
        <Button variant="outline" aria-pressed={!year && !month} onClick={() => change({ year: "", month: "" }, true)}>Semua Waktu</Button>
        <Button asChild className="sm:ml-auto"><a href={"/api/admin/stats/export?" + exportQuery}><Icon name="download" />Export CSV</a></Button>
      </div>
    </Card>
    <div role="status" data-testid="stats-filter-status" className={pending ? "text-sm text-muted" : "sr-only"}>
      {pending ? <OverviewText id="Memperbarui statistik…" en="Updating statistics…" /> : null}
    </div>
    <div aria-busy={pending} className={`min-w-0 space-y-6 ${pending ? "opacity-70" : ""}`}>
      <div data-tour="stats-kpi" className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        {([
          ["Total Views", number.format(stats.views), "preview", "text-accent"],
          ["Total Pembaca", number.format(stats.readers), "person", "text-[var(--color-success)]"],
          ["Total Postingan", number.format(total), "articles", "text-accent"],
          ["Rata-rata Posting/Bulan", number.format(total / monthCount), "chart", "text-[var(--color-warning)]"],
          ["Tanggal Paling Produktif", busiest ? `${statsDate(busiest.day)} · ${number.format(busiest.count)} artikel` : "-", "calendar", "text-muted"],
        ] as const).map(([label, value, icon, tone]) => <Card key={label} className="min-w-0 p-4 sm:p-4">
          <dl><dt className="flex items-start gap-1.5 text-sm text-muted"><span className={`shrink-0 ${tone}`}><Icon name={icon} /></span>{label}</dt>
            <dd className="mt-1 text-lg font-bold tabular-nums">{value}</dd></dl>
        </Card>)}
      </div>
      <Card data-tour="stats-chart" className="min-w-0 space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-end justify-between gap-3 [&>label]:w-full sm:[&>label]:w-36">
          <h2 className="font-display text-lg font-semibold">{type === "Donut/Pie" ? "Komposisi per Kategori" : "Aktivitas Artikel"}</h2>
          <label className="text-sm">Metrik<SingleSelect variant="surface" data-testid="stats-metric-select" className="mt-1 block min-w-0" value={metric} onValueChange={nextValue => change({ metric: nextValue as Filter["metric"] }, true)}>
            <option value="views">Views</option><option value="readers">Pembaca</option><option value="posts">Postingan</option>
          </SingleSelect></label>
        </div>
        <div role="group" aria-label="Tipe grafik" className="flex flex-wrap gap-2">
          {chartTypes.map((name) => <Button key={name} variant={type === name ? "default" : "outline"} className="rounded-md"
            aria-pressed={type === name} onClick={() => { setType(name); setPoint(""); }}><Icon name={chartIcons[name]} />{name}</Button>)}
        </div>
        {type !== "Donut/Pie" && !daily.size && <p data-testid="stats-chart-empty" className="text-sm text-muted">
          <OverviewText id="Tidak ada aktivitas untuk filter ini." en="There is no activity for these filters." />
        </p>}
        <div role="group" aria-label={`Grafik ${type}, metrik ${unit}`} onFocus={(event) => setPoint(event.target.getAttribute("aria-label") || event.target.getAttribute("title") || "")}
          onMouseOver={(event) => {
            const button = (event.target as HTMLElement).closest?.("button");
            if (button) setPoint(button.getAttribute("aria-label") || button.title || button.textContent || "");
          }}>
          {type === "Heatmap" ? <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {(calendarMonths.length ? calendarMonths : [detailMonth]).map(({ prefix, offset, buckets }) => <section key={prefix}>
              <h3 className="mb-2 text-sm font-semibold">{monthLabel(prefix)} {prefix.slice(0, 4)}</h3>
              <VisitChart buckets={buckets} type={type} selected={metric === "posts" ? filter.publishedIn ?? "" : bucket} choose={choose} offset={offset} unit={unit} />
            </section>)}
          </div> : <VisitChart buckets={type === "Donut/Pie" ? composition : visitBuckets} type={type}
            selected={type === "Donut/Pie" ? point : metric === "posts" ? filter.publishedIn ?? "" : bucket}
            choose={type === "Donut/Pie" ? (key) => {
              const item = composition.find((part) => part.key === key);
              if (item) setPoint(`${item.label}, ${number.format(item.count)} ${unit}`);
            } : choose} offset={0} unit={unit} />}
        </div>
        <p role="status" className="min-h-5 text-sm text-muted">{point}</p>
      </Card>
      <Card data-tour="stats-detail" id="stats-detail" className="min-w-0 scroll-mt-24 space-y-3 p-4 sm:p-5">
        <div className="flex flex-wrap items-end gap-3 [&>label]:min-w-0 [&>label]:max-w-full max-sm:[&>label]:w-full sm:[&>label:last-child]:w-48">
          <h2 className="mr-auto font-display text-lg font-semibold">Detail Artikel</h2>
          {(bucket || filter.publishedIn) && <Button variant="ghost" onClick={() => change({ bucket: "", publishedIn: "" })}>
            Bersihkan periode {bucket || filter.publishedIn}
          </Button>}
          <label className="text-sm">Cari artikel<input type="search" className={`${selectAlignedField} mt-1`} data-testid="stats-detail-search" maxLength={100} defaultValue={filter.q}
            onChange={(event) => {
              clearTimeout(timer.current);
              const q = event.currentTarget.value;
              timer.current = setTimeout(() => change({ q }), 300);
            }} /></label>
          <label className="text-sm">Urutkan<SingleSelect variant="surface" data-testid="stats-sort-select" className="mt-1 block min-w-0" value={filter.sort ?? "date"} onValueChange={nextValue => change({ sort: nextValue as Filter["sort"] })}>
            <option value="date">Tanggal terbaru</option><option value="date-asc">Tanggal terlama</option>
            <option value="views">Views terbanyak</option><option value="views-asc">Views tersedikit</option>
            <option value="readers">Pembaca terbanyak</option><option value="readers-asc">Pembaca tersedikit</option>
          </SingleSelect></label>
        </div>
        {children}
      </Card>
    </div>
  </div>;
}
