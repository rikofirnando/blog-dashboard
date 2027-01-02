"use client";

import { cloneElement, useState, type CSSProperties, type KeyboardEvent } from "react";
import { ActivityCalendar } from "react-activity-calendar";
import { rangeLength } from "@/lib/stats-range";
import { useDashboardEnglish } from "../../language";
import { chartNumber, type ChartRow } from "./chart-data";

const heat = Array.from({ length: 5 }, (_, index) => `var(--stats-heat-${index})`);
const heatTheme = { light: heat, dark: heat };
const time = (hour: number) => String(hour).padStart(2, "0") + ":00";
const weekdaysId = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];
const weekdaysEn = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function level(value: number, maximum: number) {
  return value > 0 ? Math.max(1, Math.ceil(4 * value / maximum)) : 0;
}

function HeatHint({ label, fallback }: { label?: string; fallback: string }) {
  return <p className="dashboard-chart-hint mt-2 min-h-5 text-xs text-muted" aria-live="polite">{label ?? fallback}</p>;
}

function Legend() {
  const en = useDashboardEnglish();
  return <div className="flex items-center gap-1.5 text-xs text-muted">
    {en ? "Less" : "Sedikit"}
    {heat.map(color => <span key={color} aria-hidden className="size-3 rounded-sm border border-rule" style={{ background: color }} />)}
    {en ? "More" : "Banyak"}
  </div>;
}

export function CalendarHeat({ rows, choose, selected }: {
  rows: ChartRow[]; choose: (id: string) => void; selected?: string;
}) {
  const en = useDashboardEnglish();
  const [focused, setFocused] = useState<string>();
  const [hovered, setHovered] = useState<string>();
  const [cursor, setCursor] = useState<string>();
  const format = new Intl.DateTimeFormat(en ? "en-US" : "id-ID", { month: "short", timeZone: "UTC" });
  const maximum = Math.max(1, ...rows.map(row => row.value ?? 0));
  const values = new Map(rows.map(row => [row.id, row]));
  const activeId = hovered ?? focused ?? selected;
  const active = activeId ? values.get(activeId) : undefined;
  const available = rows.filter(row => row.value !== null);
  const tabDate = available.some(row => row.id === cursor) ? cursor : available.at(-1)?.id;
  const describe = (row: ChartRow) => `${row.label} · ${row.value === null ? "—" : chartNumber.format(row.value)}`;
  const calendarWeekdays = en ? ["Sun", ...weekdaysEn.slice(0, 6)] : ["Min", ...weekdaysId.slice(0, 6)];
  const months = Array.from({ length: 12 }, (_, index) => format.format(new Date(Date.UTC(2025, index, 1))));
  return <div className="flex h-full flex-col justify-center">
    <div className="overflow-x-auto py-2" data-testid="stats-calendar-scroll">
      <ActivityCalendar data={rows.map(row => ({ date: row.id, count: row.value ?? 0, level: level(row.value ?? 0, maximum) }))}
        theme={heatTheme} labels={{ months, weekdays: calendarWeekdays }}
        showWeekdayLabels={["mon", "wed", "fri"]} showTotalCount={false} showColorLegend={false}
        weekStart={1} blockSize={13} blockMargin={3} blockRadius={3}
        renderBlock={(block, activity) => {
          const row = values.get(activity.date);
          if (!row) return block;
          const step = rangeLength({ from: rows[0].id, to: activity.date }) - 1;
          const enabled = row.value !== null;
          const attributes = {
            className: "dashboard-heat-block", "data-heat-date": row.id, "data-unavailable": !enabled,
            role: enabled ? "button" : undefined, tabIndex: enabled && row.id === tabDate ? 0 : -1,
            "aria-label": describe(row), "aria-pressed": enabled ? row.id === selected : undefined,
            style: { ...block.props.style, "--heat-delay": `${Math.floor(step / 7) * 4 + step % 7 * 7}ms` } as CSSProperties,
            onClick: enabled ? () => { setHovered(row.id); choose(row.id); } : undefined,
            onFocus: () => { setFocused(row.id); setCursor(row.id); }, onBlur: () => setFocused(undefined),
            onPointerEnter: () => setHovered(row.id), onPointerLeave: () => setHovered(undefined),
            onKeyDown: (event: KeyboardEvent<SVGRectElement>) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                if (enabled) choose(row.id);
              }
              const offset = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 }[event.key];
              if (!offset) return;
              event.preventDefault();
              const next = rows[step + offset];
              if (next && next.value !== null) event.currentTarget.closest("svg")?.querySelector<SVGRectElement>(`[data-heat-date="${next.id}"]`)?.focus();
            },
          };
          return cloneElement(block, attributes);
        }} />
    </div>
    <HeatHint label={active && describe(active)} fallback={en ? "Choose a day to filter articles." : "Pilih hari untuk menyaring artikel."} />
    <div className="mt-2"><Legend /></div>
  </div>;
}

export function HourHeat({ rows, choose, selected }: {
  rows: ChartRow[]; choose: (id: string) => void; selected?: string;
}) {
  const en = useDashboardEnglish();
  const [index, setIndex] = useState(0);
  const [focused, setFocused] = useState<ChartRow>();
  const [hovered, setHovered] = useState<ChartRow>();
  const maximum = Math.max(1, ...rows.map(row => row.value ?? 0));
  const sum = rows.reduce((total, row) => total + (row.value ?? 0), 0);
  const busiest = rows.find(row => row.value === maximum);
  const active = hovered ?? focused ?? rows.find(row => row.id === selected);
  function navigate(event: KeyboardEvent<HTMLButtonElement>, position: number) {
    const col = position % 24;
    const offset = { ArrowLeft: col > 0 ? -1 : 0, ArrowRight: col < 23 ? 1 : 0,
      ArrowUp: position >= 24 ? -24 : 0, ArrowDown: position < 144 ? 24 : 0 }[event.key];
    if (offset === undefined) return;
    event.preventDefault();
    event.currentTarget.closest("[data-hour-grid]")?.querySelector<HTMLButtonElement>(`[data-hour-index="${position + offset}"]`)?.focus();
  }
  return <div className="flex h-full flex-col justify-center">
    <div className="overflow-x-auto p-1">
      <div className="grid min-w-[510px] grid-cols-[2rem_repeat(24,minmax(0,1fr))] gap-1 text-center text-[10px] text-muted" data-hour-grid>
        <span />
        {Array.from({ length: 24 }, (_, hour) => <span key={hour}>{hour % 4 === 0 ? time(hour) : ""}</span>)}
        {(en ? weekdaysEn : weekdaysId).map((day, weekday) => <div key={day} className="contents">
          <span>{day}</span>
          {rows.slice(weekday * 24, weekday * 24 + 24).map((row, hour) => {
            const position = weekday * 24 + hour;
            return <button key={row.id} type="button" aria-label={`${row.label} · ${chartNumber.format(row.value ?? 0)}`}
              aria-pressed={selected === row.id} data-hour-index={position} tabIndex={index === position ? 0 : -1}
              className="dashboard-heat-block min-h-3 rounded-sm border border-rule"
              style={{ background: heat[level(row.value ?? 0, maximum)], "--heat-delay": `${hour * 8 + weekday * 7}ms` } as CSSProperties}
              onFocus={() => { setIndex(position); setFocused(row); }} onBlur={() => setFocused(undefined)}
              onPointerEnter={() => setHovered(row)} onPointerLeave={() => setHovered(undefined)}
              onClick={() => { setHovered(row); choose(row.id); }} onKeyDown={event => navigate(event, position)} />;
          })}
        </div>)}
      </div>
    </div>
    <HeatHint label={active && `${active.label} · ${chartNumber.format(active.value ?? 0)}`}
      fallback={sum >= 100 && busiest ? `${en ? "Busiest" : "Paling ramai"}: ${busiest.label}` : "WIB (Asia/Jakarta)"} />
    <div className="mt-2"><Legend /></div>
  </div>;
}
