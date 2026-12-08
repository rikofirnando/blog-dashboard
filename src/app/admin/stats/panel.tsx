"use client";

import Link from "next/link";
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
type Activity = Awaited<ReturnType<typeof publicationStats>>[number];
type Bucket = { key: string; label: string; count: number };

function Bars({ title, buckets, select, selected }: {
  title: string; buckets: Bucket[]; select: (key: string) => void; selected: string;
}) {
  const maximum = Math.max(1, ...buckets.map(({ count }) => count));
  return <Card className="space-y-3">
    <h2 className="font-display text-xl font-bold">{title}</h2>
    <div className="flex gap-1 overflow-x-auto pb-2">
      {buckets.map(({ key, label, count }) => <button key={key} type="button" aria-pressed={key === selected}
        aria-label={`${label}, ${count} artikel`} title={`${label} · ${count}`} onClick={() => select(key)}
        className="grid min-w-8 flex-1 grid-rows-[6rem_auto] items-end gap-1 rounded px-1 text-xs focus-visible:outline-focus aria-pressed:bg-[var(--color-hover)]">
        <span className="mx-auto block w-full max-w-10 rounded-t bg-accent" style={{ height: `max(2px, ${100 * count / maximum}%)`, opacity: count ? 0.9 : 0.2 }} />
        <span className="truncate">{label}</span>
      </button>)}
    </div>
  </Card>;
}

export function PublicationStats({ rows, currentYear }: { rows: Activity[]; currentYear: string }) {
  const years = [...new Set([currentYear, ...rows.map(({ date }) => date.slice(0, 4))])].sort().reverse();
  const [year, setYear] = useState("");
  const [month, setMonth] = useState("");
  const [status, setStatus] = useState("");
  const [selection, select] = useState("");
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
  const detail = active.filter(({ date }) => !selection || (selection.length === 2 ? date.slice(5, 7) === selection : date.startsWith(selection)));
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
  const monthCount = (year ? 1 : years.length) * (month ? 1 : 12);
  const number = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 });
  return <div className="space-y-4">
    <Card className="grid gap-3 sm:grid-cols-3">
      <label>Tahun<select className={field} value={year} onChange={(event) => { setYear(event.target.value); select(""); }}>
        <option value="">Semua Tahun</option>{years.map((value) => <option key={value}>{value}</option>)}
      </select></label>
      <label>Bulan<select className={field} value={month} onChange={(event) => { setMonth(event.target.value); select(""); }}>
        <option value="">Semua Bulan</option>{months.map((label, index) => <option key={label} value={pad(index + 1)}>{label}</option>)}
      </select></label>
      <label>Status Artikel<select className={field} value={status} onChange={(event) => { setStatus(event.target.value); select(""); }}>
        <option value="">Semua</option>{(["published", "scheduled", "draft"] as const).map((value) => <option key={value} value={value}>{labels[value]}</option>)}
      </select></label>
    </Card>
    <div className="grid gap-3 sm:grid-cols-3">
      {[["Total postingan", number.format(active.length)], ["Rata-rata posting per bulan", number.format(active.length / monthCount)],
        ["Tanggal paling produktif", busiest ? `${dateLabel(busiest[0])} · ${busiest[1]} artikel` : "—"]].map(([label, value]) =>
        <Card key={label}><dl><dt className="text-sm text-muted">{label}</dt><dd className="mt-1 text-xl font-bold text-accent">{value}</dd></dl></Card>)}
    </div>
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
    <Card className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-xl font-bold">Detail artikel{selection && " · " + (selection.length === 10 ? dateLabel(selection) : selection.length === 2 ? months[Number(selection) - 1] : selection)}</h2>
        {selection && <button type="button" className="text-sm font-semibold text-accent underline" onClick={() => select("")}>Bersihkan pilihan</button>}
      </div>
      <p className="text-sm text-muted" role="status">{detail.length} artikel · Waktu dalam WIB</p>
      <div className="max-h-[34rem] overflow-auto">
        <table className="admin-table w-full text-left">
          <thead><tr><th>Judul</th><th>Tanggal</th><th>Jam tayang</th><th>Kategori</th><th>Status</th><th>Aksi</th></tr></thead>
          <tbody>{detail.map(({ id, title, date, time, category, status, permalink }) => <tr key={id}>
            <td>{title}</td><td className="whitespace-nowrap">{dateLabel(date)}</td><td>{status === "draft" ? "—" : time}</td><td>{category || "—"}</td>
            <td><StatusBadge tone={status === "published" ? "green" : status === "scheduled" ? "amber" : "gray"}>{labels[status]}</StatusBadge></td>
            <td className="whitespace-nowrap"><Link className="text-accent underline" href={status === "published" ? "/p/" + permalink : "/admin/posts/" + id}>Buka {status === "published" ? "artikel" : "editor"}</Link></td>
          </tr>)}</tbody>
        </table>
      </div>
    </Card>
  </div>;
}
