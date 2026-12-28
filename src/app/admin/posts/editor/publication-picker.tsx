"use client";

import { SingleSelect } from "@/components/ui/single-select";
import { useId, useState } from "react";
import { dateLabel, field } from "../../client";
import { localDate, manualPublicationDate, publicationDate } from "./model";
import { ToolbarControl } from "./toolbar-controls";
import { ToolbarIcon } from "./toolbar-icons";

const months = Array.from({ length: 12 }, (_, month) =>
  new Intl.DateTimeFormat("id-ID", { month: "long", timeZone: "UTC" }).format(Date.UTC(2026, month, 1)));
const weekdays = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];
const pad = (value: number) => String(value).padStart(2, "0");

export function PublicationPicker({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const [manual, setManual] = useState<string>();
  const [invalid, setInvalid] = useState(false);
  const [today, setToday] = useState("");
  const [selection, setSelection] = useState("");
  const [time, setTime] = useState("00:00");
  const [monthKey, setMonthKey] = useState("2026-01");
  const [year, month] = monthKey.split("-").map(Number);
  const firstWeekday = (new Date(Date.UTC(year, month - 1, 1)).getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const date = publicationDate(value);

  function begin() {
    if (open) { setOpen(false); return; }
    setManual(undefined);
    setInvalid(false);
    const now = localDate(new Date().toISOString());
    setToday(now.slice(0, 10));
    setSelection(value.slice(0, 10));
    setTime((value || now).slice(11));
    setMonthKey((value || now).slice(0, 7));
    setOpen(true);
  }

  function move(amount: number) {
    const next = new Date(Date.UTC(year, month - 1 + amount, 1));
    if (next.getUTCFullYear() >= 100 && next.getUTCFullYear() <= 9999) setMonthKey(next.toISOString().slice(0, 7));
  }

  function apply(next: string) {
    onChange(next);
    setOpen(false);
  }

  const selected = selection ? selection + "T" + time : "";
  const typed = manual ?? selected.replace("T", " ");

  function applyInput() {
    if (!typed.trim()) { apply(""); return; }
    const next = manualPublicationDate(typed);
    setInvalid(!next);
    if (!next) return;
    apply(next);
  }

  function changeManual(value: string) {
    const next = manualPublicationDate(value);
    setManual(value);
    setInvalid(value.length === 16 && !next);
    if (next) {
      onChange(next);
      setSelection(next.slice(0, 10));
      setMonthKey(next.slice(0, 7));
      setTime(next.slice(11));
    }
  }

  return <div className="space-y-2">
    <p id={id + "-label"} className="font-medium">Waktu terbit (Asia/Jakarta)</p>
    <div aria-labelledby={id + "-label"} role="group" className="flex items-center gap-1">
      <span className={field + " flex min-h-10 min-w-0 items-center border-ui-border-input text-sm"}>{date ? dateLabel(date.toISOString()) : "Belum diatur"}</span>
      <ToolbarControl label="Pilih tanggal dan waktu terbit" variant="outline" aria-expanded={open} aria-controls={open ? id : undefined} onClick={begin}>
        <ToolbarIcon name="calendar" />
      </ToolbarControl>
    </div>
    {open && <div id={id} role="group" aria-label="Waktu terbit" className="space-y-3 rounded-lg border border-rule bg-paper p-2">
      <label className="grid gap-1 text-sm">Tanggal dan jam manual
        <input type="text" className={field} placeholder="DD/MM/YYYY HH:mm" title="DD/MM/YYYY HH:mm atau YYYY-MM-DD HH:mm"
          value={typed} maxLength={16} aria-invalid={invalid} aria-describedby={invalid ? id + "-error" : undefined}
          onChange={(event) => changeManual(event.target.value)}
          onBlur={() => { if (manual?.trim()) setInvalid(!manualPublicationDate(manual)); }}
          onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); applyInput(); } }} />
      </label>
      {invalid && <p id={id + "-error"} role="alert" className="text-xs text-[var(--color-danger)]">Gunakan tanggal valid dalam format DD/MM/YYYY HH:mm atau YYYY-MM-DD HH:mm.</p>}
      <div className="flex items-center gap-1">
        <ToolbarControl label="Bulan sebelumnya" variant="outline" onClick={() => move(-1)}><ToolbarIcon name="previous" /></ToolbarControl>
        <SingleSelect className="mt-1 block min-w-0" aria-label="Bulan" title="Bulan" value={month} onValueChange={nextValue => setMonthKey(year + "-" + pad(+nextValue))}>
          {months.map((name, index) => <option key={name} value={index + 1}>{name}</option>)}
        </SingleSelect>
        <input className={field + " min-w-0 max-w-20 px-1"} type="number" min={100} max={9999} aria-label="Tahun" title="Tahun"
          key={year} defaultValue={year} onBlur={(event) => {
            const next = event.target.valueAsNumber;
            if (Number.isInteger(next) && next >= 100 && next <= 9999) setMonthKey(String(next).padStart(4, "0") + "-" + pad(month));
            else event.target.value = String(year);
          }} onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }} />
        <ToolbarControl label="Bulan berikutnya" variant="outline" onClick={() => move(1)}><ToolbarIcon name="next" /></ToolbarControl>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-sm">
        {weekdays.map((day) => <span className="py-1 text-muted" key={day}>{day}</span>)}
        {Array.from({ length: firstWeekday }, (_, index) => <span aria-hidden="true" key={"empty-" + index} />)}
        {Array.from({ length: days }, (_, index) => {
          const day = index + 1;
          const key = monthKey + "-" + pad(day);
          return <button type="button" key={key} aria-label={day + " " + months[month - 1] + " " + year}
            aria-current={today === key ? "date" : undefined} aria-pressed={selection === key} title={day + " " + months[month - 1]} onClick={() => { setSelection(key); setManual(undefined); setInvalid(false); }}
            className={"aspect-square rounded-md border transition-colors focus-visible:outline-focus " + (selection === key
              ? "border-accent bg-accent font-semibold text-[var(--color-on-accent)]" : today === key ? "border-accent text-accent hover:bg-[var(--color-hover)]"
                : "border-transparent hover:bg-[var(--color-hover)]")}>{day}</button>;
        })}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className="grid gap-2 text-sm">Jam<SingleSelect aria-label="Jam" className="mt-1 block min-w-0" value={time.slice(0, 2)} onValueChange={nextValue => { setTime(nextValue + time.slice(2)); setManual(undefined); setInvalid(false); }}>
          {Array.from({ length: 24 }, (_, hour) => <option key={hour}>{pad(hour)}</option>)}
        </SingleSelect></label>
        <label className="grid gap-2 text-sm">Menit<SingleSelect aria-label="Menit" className="mt-1 block min-w-0" value={time.slice(3)} onValueChange={nextValue => { setTime(time.slice(0, 3) + nextValue); setManual(undefined); setInvalid(false); }}>
          {Array.from({ length: 60 }, (_, minute) => <option key={minute}>{pad(minute)}</option>)}
        </SingleSelect></label>
      </div>
      <div className="flex flex-wrap justify-end gap-1">
        <ToolbarControl label="Sekarang" onClick={() => apply(localDate(new Date().toISOString()))}><ToolbarIcon name="history" /></ToolbarControl>
        <ToolbarControl label="Reset" variant="outline" onClick={() => apply("")}><ToolbarIcon name="restore" /></ToolbarControl>
        <ToolbarControl label="Terapkan" variant="default" disabled={!typed} onClick={() => applyInput()}><ToolbarIcon name="check" /></ToolbarControl>
      </div>
    </div>}
  </div>;
}
