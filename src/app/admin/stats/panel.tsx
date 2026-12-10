"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { z } from "zod";
import type { statsFilter } from "@/lib/stats-input";
import { useState } from "react";
import { Card } from "@/components/ui/surface";
import type { publicationStats } from "@/server/services/publication-stats";
import { field } from "../client";
import { StatusBadge } from "../status-badge";

const labels = { published: "Terbit", scheduled: "Terjadwal", draft: "Draf", archived: "Arsip" };
const monthFormat = new Intl.DateTimeFormat("id-ID", { month: "long", timeZone: "UTC" });
const dateFormat = new Intl.DateTimeFormat("id-ID", { dateStyle: "long", timeZone: "UTC" });
const months = Array.from({ length: 12 }, (_, index) => monthFormat.format(new Date(Date.UTC(2024, index, 1))));
const pad = (value: number) => String(value).padStart(2, "0");
const dateLabel = (value: string) => dateFormat.format(new Date(value));
type Stats = Awaited<ReturnType<typeof publicationStats>>;
type Filter = z.infer<typeof statsFilter>;
const chartTypes = ["Bar", "Line", "Area", "Pie/Donut", "Heatmap"] as const;
type ChartType = typeof chartTypes[number];
type Bucket = { key: string; label: string; count: number };

function Bars({ title, buckets, select, selected, unit = "artikel" }: {
  title: string; buckets: Bucket[]; select: (key: string) => void; selected: string; unit?: string;
}) {
  const maximum = Math.max(1, ...buckets.map(({ count }) => count));
  return <Card className="space-y-3">
    <h2 className="font-display text-xl font-bold">{title}</h2>
    <div className="flex gap-1 overflow-x-auto pb-2">
      {buckets.map(({ key, label, count }) => <button key={key} type="button" aria-pressed={key === selected}
        aria-label={`${label}, ${count} ${unit}`} title={`${label} · ${count}`} onClick={() => select(key)}
        className="grid min-w-8 flex-1 grid-rows-[6rem_auto] items-end gap-1 rounded px-1 text-xs focus-visible:outline-focus aria-pressed:bg-[var(--color-hover)]">
        <span className="mx-auto block w-full max-w-10 rounded-t bg-accent" style={{ height: `max(2px, ${100 * count / maximum}%)`, opacity: count ? 0.9 : 0.2 }} />
        <span className="truncate">{label}</span>
      </button>)}
    </div>
  </Card>;
}

function VisitChart({ buckets, type, selected, choose, offset }: {
  buckets: Bucket[]; type: ChartType; selected: string; choose: (key: string) => void; offset: number;
}) {
  const max = Math.max(1, ...buckets.map(({ count }) => count));
  const total = buckets.reduce((sum, { count }) => sum + count, 0);
  const color = (index: number) => `hsl(${(202 + index * 137.508) % 360} 56% 46%)`;
  if (type === "Bar") return <Bars title="Views per periode" buckets={buckets} select={choose} selected={selected} unit="kunjungan" />;
  if (type === "Pie/Donut") {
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
          {parts.map(({ key, label, count, color, length, offset }) => <circle key={key}
            cx="50" cy="50" r="39" fill="none" stroke={color} strokeWidth={selected === key ? 21 : 18} pathLength="100"
            strokeDasharray={`${length} ${100 - length}`} strokeDashoffset={-offset} transform="rotate(-90 50 50)"
            className="cursor-pointer hover:opacity-80" onClick={() => choose(key)}>
            <title>{label} · {count} kunjungan</title>
          </circle>)}
        </svg>
        <span className="pointer-events-none text-xl font-bold tabular-nums">{total.toLocaleString("id-ID")}</span>
      </div>
      <div className="grid max-h-52 flex-1 grid-cols-2 gap-1 overflow-auto sm:grid-cols-3">
        {buckets.map(({ key, count, label }, index) => <button type="button" key={key} aria-pressed={selected === key} onClick={() => choose(key)}
          className="flex items-center gap-2 rounded px-2 py-1 text-left text-xs hover:bg-[var(--color-hover)] aria-pressed:bg-[var(--color-hover)]">
          <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ background: color(index) }} />{label} · {count}
        </button>)}
      </div>
    </div>;
  }
  if (type === "Heatmap") return <div className="grid grid-cols-7 gap-1.5 text-center text-xs">
    {["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"].map((day) => <span key={day} className="text-muted">{day}</span>)}
    {Array.from({ length: offset }, (_, index) => <span key={index} />)}
    {buckets.map(({ key, label, count }) => <button type="button" key={key} aria-pressed={selected === key}
      aria-label={`${dateLabel(key)}, ${count} kunjungan`} title={`${dateLabel(key)} · ${count}`}
      className="min-h-9 rounded-md border border-rule font-medium hover:border-accent aria-pressed:border-accent"
      style={{ background: `color-mix(in srgb, var(--color-accent) ${50 * count / max}%, var(--color-paper))` }}
      onClick={() => choose(key)}>{label}</button>)}
  </div>;

  const points = buckets.map(({ count }, index) => [100 * (index + .5) / buckets.length, 94 - count / max * 86]);
  const line = points.map((point) => point.join(",")).join(" ");
  return <div className="relative overflow-x-auto">
    <div className="relative min-w-[18rem]">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-28 w-full text-accent">
        {[24, 47, 70, 94].map((y) => <path key={y} d={`M0 ${y}H100`} stroke="var(--color-rule)" strokeWidth="1" vectorEffect="non-scaling-stroke" />)}
        {type === "Area" && <polygon points={`${points[0][0]},94 ${line} ${points.at(-1)![0]},94`} fill="currentColor" opacity=".2" />}
        <polyline points={line} fill="none" stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="flex">
        {buckets.map(({ key, label, count }, index) => <button key={key} type="button" aria-pressed={selected === key}
          aria-label={`${label}, ${count} kunjungan`} title={`${label} · ${count}`} onClick={() => choose(key)}
          className="relative flex h-36 min-w-0 flex-1 items-end justify-center rounded text-xs hover:bg-[var(--color-hover)] aria-pressed:bg-[var(--color-hover)]">
          <span aria-hidden="true" className="absolute left-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent" style={{ top: `${points[index][1] * 1.12}px` }} />
          <span className="truncate">{label}</span>
        </button>)}
      </div>
    </div>
  </div>;
}

export function PublicationStats({ stats, currentYear, filter }: { stats: Stats; currentYear: string; filter: Filter }) {
  const { rows, trend } = stats;
  const years = [...new Set([currentYear, ...stats.visitYears, ...rows.map(({ date }) => date.slice(0, 4))])].sort().reverse();
  const { year = "", month = "", status = "", bucket: visitSelection = "" } = filter;
  const router = useRouter();
  const [selection, setSelection] = useState("");
  const [type, setType] = useState<ChartType>("Bar");
  function changeFilter(key: keyof Filter, value: string) {
    const params = new URLSearchParams(filter);
    if (key !== "bucket") params.delete("bucket");
    if (value) params.set(key, value);
    else params.delete(key);
    setSelection("");
    router.replace("/admin/stats?" + params, { scroll: false });
  }
  function select(key: string) {
    if (visitSelection) {
      const params = new URLSearchParams(filter);
      params.delete("bucket");
      router.replace("/admin/stats?" + params, { scroll: false });
    }
    setSelection(key === selection ? "" : key);
  }
  function chooseVisit(key: string) {
    changeFilter("bucket", key === visitSelection ? "" : key);
    document.getElementById("stats-detail")?.scrollIntoView({ block: "nearest" });
  }
  const active = rows.filter((row) => (!status || row.status === status) && (!year || row.date.startsWith(year)) && (!month || row.date.slice(5, 7) === month));
  const days = new Map<string, number>();
  const monthCounts = new Map<string, number>();
  const yearCounts = new Map<string, number>();
  active.forEach(({ date }) => {
    const monthKey = date.slice(5, 7);
    const yearKey = date.slice(0, 4);
    days.set(date, (days.get(date) ?? 0) + 1);
    monthCounts.set(monthKey, (monthCounts.get(monthKey) ?? 0) + 1);
    yearCounts.set(yearKey, (yearCounts.get(yearKey) ?? 0) + 1);
  });
  const busiest = [...days].sort(([a, ac], [b, bc]) => bc - ac || a.localeCompare(b))[0];
  function matches(day: string, key: string) {
    return key.length === 2 ? day.slice(5, 7) === key : day.startsWith(key);
  }
  const activeIds = new Set(active.map(({ id }) => id));
  const visibleRows = rows.filter((row) => (!status || row.status === status) &&
    (visitSelection ? row.views > 0 : activeIds.has(row.id) || (!selection && row.views > 0)));
  const detail = visibleRows.filter(({ date }) => !selection || matches(date, selection));
  const calendarYear = year || (selection.length >= 4 ? selection.slice(0, 4) : active[0]?.date.slice(0, 4)) || currentYear;
  const calendarMonth = month || (selection.length === 2 ? selection : selection.slice(5, 7)) || active.find(({ date }) => date.startsWith(calendarYear))?.date.slice(5, 7) || "01";
  const calendarPrefix = calendarYear + "-" + calendarMonth;
  const daysOfMonth = new Date(Date.UTC(Number(calendarYear), Number(calendarMonth), 0)).getUTCDate();
  const daily = Array.from({ length: daysOfMonth }, (_, index) => {
    const label = pad(index + 1);
    const key = calendarPrefix + "-" + label;
    return { key, label, count: days.get(key) ?? 0 };
  });
  const blankDays = (new Date(calendarPrefix + "-01").getUTCDay() + 6) % 7;
  const lastVisit = trend.reduce((latest, { day }) => day > latest ? day : latest, "");
  const visitYear = year || lastVisit.slice(0, 4) || currentYear;
  const visitMonth = month || lastVisit.slice(5, 7) || String(new Date().getMonth() + 1).padStart(2, "0");
  const prefix = visitYear + "-" + visitMonth;
  const visitOffset = (new Date(prefix + "-01").getUTCDay() + 6) % 7;
  const visitDays = new Date(Date.UTC(Number(visitYear), Number(visitMonth), 0)).getUTCDate();
  const dailyVisits = type === "Heatmap" || (year && month);
  const visitBuckets = dailyVisits
    ? Array.from({ length: visitDays }, (_, index) => ({ key: prefix + "-" + pad(index + 1), label: pad(index + 1), count: 0 }))
    : month ? years.map((key) => ({ key, label: key, count: 0 })) : months.map((label, index) => ({ key: pad(index + 1), label: label.slice(0, 3), count: 0 }));
  const bucketsByKey = new Map(visitBuckets.map((bucket) => [bucket.key, bucket]));
  for (const { day, views } of trend) {
    const bucket = bucketsByKey.get(dailyVisits ? day : month ? day.slice(0, 4) : day.slice(5, 7));
    if (bucket) bucket.count += views;
  }
  const monthCount = (year ? 1 : years.length) * (month ? 1 : 12);
  const number = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 });
  return <div className="space-y-4">
    <Card className="grid gap-3 sm:grid-cols-3">
      <label>Tahun<select className={field} value={year} onChange={(event) => changeFilter("year", event.target.value)}>
        <option value="">Semua Tahun</option>{years.map((value) => <option key={value}>{value}</option>)}
      </select></label>
      <label>Bulan<select className={field} value={month} onChange={(event) => changeFilter("month", event.target.value)}>
        <option value="">Semua Bulan</option>{months.map((label, index) => <option key={label} value={pad(index + 1)}>{label}</option>)}
      </select></label>
      <label>Status Artikel<select className={field} value={status} onChange={(event) => changeFilter("status", event.target.value)}>
        <option value="">Semua</option>{(["published", "scheduled", "draft", "archived"] as const).map((value) => <option key={value} value={value}>{labels[value]}</option>)}
      </select></label>
    </Card>
    <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-5">
      {[["Total Views", number.format(stats.views)], ["Total Pembaca", number.format(stats.readers)], ["Total postingan", number.format(active.length)], ["Rata-rata posting per bulan", number.format(active.length / monthCount)],
        ["Tanggal paling produktif", busiest ? `${dateLabel(busiest[0])} · ${busiest[1]} artikel` : "—"]].map(([label, value]) =>
        <Card key={label} className="border-t-2 border-t-accent"><dl><dt className="text-sm text-muted">{label}</dt><dd className="mt-1 text-xl font-bold text-accent">{value}</dd></dl></Card>)}
    </div>
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-xl font-bold">Tren kunjungan artikel{dailyVisits ? ` · ${months[Number(visitMonth) - 1]} ${visitYear}` : ""}</h2>
        <label className="flex items-center gap-2 text-sm">Tipe grafik<select className={field} value={type} onChange={(event) => { setType(event.target.value as ChartType); if (visitSelection) changeFilter("bucket", ""); }}>
          {chartTypes.map((name) => <option key={name}>{name}</option>)}
        </select></label>
      </div>
      <VisitChart buckets={visitBuckets} type={type} selected={visitSelection} choose={chooseVisit} offset={visitOffset} />
    </Card>
    <div className="grid gap-4 xl:grid-cols-2">
      <Bars title="Aktivitas per tahun" selected={selection} select={select} buckets={(year ? [year] : years).map((key) => ({ key, label: key, count: yearCounts.get(key) ?? 0 }))} />
      <Bars title="Aktivitas per bulan" selected={selection} select={select} buckets={months.flatMap((label, index) => {
        const key = pad(index + 1);
        return month && month !== key ? [] : [{ key, label: label.slice(0, 3), count: monthCounts.get(key) ?? 0 }];
      })} />
      <Bars title={`Aktivitas harian · ${months[Number(calendarMonth) - 1]} ${calendarYear}`} selected={selection} select={select} buckets={daily} />
      <Card className="space-y-3">
        <h2 className="font-display text-xl font-bold">Kalender aktivitas · {months[Number(calendarMonth) - 1]} {calendarYear}</h2>
        <div className="grid grid-cols-7 gap-1 text-center text-xs">
          {["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"].map((label) => <span className="text-muted" key={label}>{label}</span>)}
          {Array.from({ length: blankDays }, (_, index) => <span aria-hidden key={index} />)}
          {daily.map(({ key, label, count }) => <button key={key} type="button" aria-label={`${dateLabel(key)}, ${count} artikel`}
            aria-pressed={selection === key} title={`${dateLabel(key)} · ${count} artikel`} onClick={() => select(key)}
            style={{ backgroundColor: `color-mix(in srgb, var(--color-accent) ${count ? Math.min(46, 12 + count * 7) : 0}%, var(--color-paper))` }}
            className="min-h-8 rounded border border-rule font-medium hover:border-accent focus-visible:outline-focus aria-pressed:border-accent">{label}</button>)}
        </div>
      </Card>
    </div>
    <Card id="stats-detail" className="scroll-mt-24 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-xl font-bold">Detail artikel{selection && " · " + (selection.length === 10 ? dateLabel(selection) : selection.length === 2 ? months[Number(selection) - 1] : selection)}</h2>
        {(selection || visitSelection) && <button type="button" className="text-sm font-semibold text-accent underline"
          onClick={() => { setSelection(""); if (visitSelection) changeFilter("bucket", ""); }}>Bersihkan pilihan</button>}
      </div>
      <p className="text-sm text-muted" role="status">{detail.length} artikel · Waktu dalam WIB{visitSelection && ` · Periode kunjungan ${visitSelection}`}</p>
      <div className="max-h-[34rem] overflow-auto">
        <table className="admin-table w-full text-left">
          <thead><tr><th>Judul</th><th>Tanggal</th><th>Jam tayang</th><th>Kategori</th><th>Status</th><th>Views</th><th>Pembaca</th><th>Aksi</th></tr></thead>
          <tbody>{detail.map(({ id, title, date, time, category, status, permalink, views, readers }) => <tr key={id}>
            <td>{title}</td><td className="whitespace-nowrap">{dateLabel(date)}</td><td>{status === "draft" ? "—" : time}</td><td>{category || "—"}</td>
            <td><StatusBadge tone={status === "published" ? "green" : status === "scheduled" ? "amber" : "gray"}>{labels[status]}</StatusBadge></td>
            <td className="tabular-nums">{number.format(views)}</td><td className="tabular-nums">{number.format(readers)}</td>
            <td className="whitespace-nowrap"><Link className="text-accent underline" href={status === "published" ? "/p/" + permalink : "/admin/posts/" + id}>Buka {status === "published" ? "artikel" : "editor"}</Link></td>
          </tr>)}</tbody>
        </table>
      </div>
    </Card>
  </div>;
}
