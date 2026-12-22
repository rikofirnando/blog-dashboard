"use client";

import { lazy, Suspense, useState } from "react";
import { useDashboardEnglish } from "../language";
import { localDate } from "../posts/editor/model";
import { Action } from "./controls";
import { dayLabel, futureSlot, parseDay, presetRange, wibRange, type Preset } from "./dates";

const Calendar = lazy(() => import("./calendar"));
const presets: [Preset, string, string][] = [
  ["today", "Hari ini", "Today"], ["week", "7 hari", "7 days"], ["month", "30 hari", "30 days"],
  ["currentMonth", "Bulan ini", "This month"], ["year", "Tahun ini", "This year"], ["all", "Semua waktu", "All time"],
];

export function DateRange({ apply }: { apply: (range: { start: Date; end: Date } | null) => void }) {
  const en = useDashboardEnglish();
  const [month, move] = useState(() => localDate(new Date().toISOString()).slice(0, 7));
  const [[from, until], set] = useState(["", ""]);
  const start = parseDay(from), end = parseDay(until);
  const range = wibRange(from, until);
  return <fieldset className="min-w-0 space-y-3">
    <legend>{en ? "Date range" : "Rentang tanggal"} (WIB)</legend>
    <div className="flex flex-wrap gap-1">{presets.map(([key, id, english]) =>
      <Action variant="ghost" compact key={key} onClick={() => {
        const [a, b] = presetRange(key, new Date());
        set([dayLabel(a), dayLabel(b)]);
        if (a) move(a.slice(0, 7));
      }}>{en ? english : id}</Action>)}</div>
    <div className="grid grid-cols-2 gap-2">
      {[from, until].map((text, i) => <label key={i}>{i ? (en ? "Until" : "Sampai") : (en ? "From" : "Dari")}
        <input className="ui-field" placeholder="DD/MM/YYYY" value={text} onChange={event => {
          const value = event.target.value;
          set(i ? [from, value] : [value, until]);
          const day = parseDay(value);
          if (day) move(day.slice(0, 7));
        }} /></label>)}
    </div>
    <Suspense fallback={<progress />}><Calendar double month={month} move={move} selected={start} end={end}
      choose={day => set(!start || end || day < start ? [dayLabel(day), ""] : [from, dayLabel(day)])} /></Suspense>
    {range === undefined && <p role="status">{en ? "Enter both dates in order." : "Isi kedua tanggal secara berurutan."}</p>}
    <div className="flex justify-end gap-2">
      <Action variant="secondary" onClick={() => { set(["", ""]); apply(null); }}>Reset</Action>
      <Action disabled={range === undefined} onClick={() => { if (range !== undefined) apply(range); }}>{en ? "Apply" : "Terapkan"}</Action>
    </div>
  </fieldset>;
}

export function ScheduleTime({ next, apply }: { next?: Date; apply: (slot: Date) => void }) {
  const en = useDashboardEnglish();
  const [now, update] = useState(() => new Date());
  const today = localDate(now.toISOString()).slice(0, 10);
  const [day, choose] = useState(today);
  const [month, move] = useState(day.slice(0, 7));
  const [time, change] = useState("");
  return <fieldset className="space-y-2">
    <legend>{dayLabel(day)} WIB</legend>
    <Suspense fallback={<progress />}><Calendar month={month} move={move} selected={day} minimum={today} choose={choose} /></Suspense>
    <label>{en ? "Time" : "Jam"} (WIB)<input className="ui-field" placeholder="HH.mm" maxLength={5}
      value={time} onChange={event => change(event.target.value)} /></label>
    <div className="flex flex-wrap gap-2">
      {["09.00", "12.00", "19.00"].map(t => <Action key={t} variant="secondary" disabled={!futureSlot(day, t, now)}
        onClick={() => change(t)}>{t}</Action>)}
      {next && next > now && <Action variant="secondary" onClick={() => {
        const value = localDate(next.toISOString());
        choose(value.slice(0, 10)); move(value.slice(0, 7)); change(value.slice(11).replace(":", "."));
      }}>{en ? "Next slot" : "Slot berikutnya"}</Action>}
    </div>
    {time && !futureSlot(day, time, now) && <p role="alert">{en ? "Choose a future time (HH.mm)." : "Pilih waktu mendatang (HH.mm)."}</p>}
    <Action disabled={!futureSlot(day, time, now)} onClick={() => {
      const current = new Date();
      update(current);
      const slot = futureSlot(day, time, current);
      if (slot) apply(slot);
    }}>{en ? "Apply" : "Terapkan"}</Action>
  </fieldset>;
}
