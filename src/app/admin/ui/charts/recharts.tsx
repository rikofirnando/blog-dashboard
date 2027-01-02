"use client";

import { useId, useState } from "react";
import { Area, Bar, BarChart, CartesianGrid, Cell, ComposedChart, Line, Pie, PieChart, Rectangle,
  ResponsiveContainer, Sector, Tooltip, XAxis, YAxis, matchByDataKey, useIsTooltipActive,
  type BarShapeProps, type PieSectorShapeProps } from "recharts";
import { useDashboardEnglish } from "../../language";
import { chartNumber, type ChartRow } from "./chart-data";

const primary = "var(--ui-primary)";
const tick = { fill: "var(--ui-muted)", fontSize: 11 };
const motion = { isAnimationActive: "auto", animationEasing: "ease-out", animationMatchBy: matchByDataKey("id") } as const;
const tooltip = {
  contentStyle: { background: "var(--ui-surface)", borderColor: "var(--ui-border)", borderRadius: 8,
    color: "var(--ui-text)", whiteSpace: "normal", maxWidth: "min(17rem, 65vw)", overflowWrap: "anywhere" } as const,
  itemStyle: { color: "var(--ui-text)" }, isAnimationActive: "auto" as const, animationDuration: 150,
  formatter: (value: unknown) => chartNumber.format(Number(value)),
};
const compact = new Intl.NumberFormat("id-ID", { notation: "compact", maximumFractionDigits: 1 });

function useDuration(rows: ChartRow[]) {
  const [animation, setAnimation] = useState({ rows, duration: 600 });
  if (animation.rows !== rows) {
    setAnimation({ rows, duration: 300 });
    return 300;
  }
  return animation.duration;
}

function CurrentBar({ isActive, ...rectangle }: BarShapeProps) {
  const active = useIsTooltipActive();
  return <Rectangle {...rectangle} opacity={active && !isActive ? .6 : 1}
    radius={[0, 4, 4, 0]} className="dashboard-chart-mark" />;
}

const rankShape = (props: BarShapeProps) => <CurrentBar {...props} />;
const axis = { tick, tickLine: false, axisLine: false } as const;
const guides = { stroke: "var(--ui-muted)", strokeDasharray: "4 4" } as const;
const shortTitle = (title: string) => title.length > 20 ? title.slice(0, 19) + "…" : title;

export function TrendChart({ rows, kind, label, previousLabel }: {
  rows: ChartRow[]; kind: "line" | "area" | "bar"; label: string; previousLabel?: string;
}) {
  const en = useDashboardEnglish();
  const gradient = useId();
  const duration = useDuration(rows);
  const props = { ...motion, animationDuration: duration, dataKey: "value", name: label };
  const activeDot = { r: 6, fill: primary, stroke: "var(--ui-surface)", strokeWidth: 2 };
  if (rows.length === 1) return <div className="grid h-full content-center justify-items-center gap-2 text-center">
    <strong className="font-display text-3xl tabular-nums">{chartNumber.format(rows[0].value ?? 0)}</strong>
    <p className="text-sm text-muted">{rows[0].label} · {en ? "Only one data point in this period." : "Hanya satu titik data pada periode ini."}</p>
  </div>;
  return <ResponsiveContainer width="100%" height="100%" debounce={60}>
    <ComposedChart data={rows} accessibilityLayer title={label} margin={{ top: 12, right: 22, left: 0, bottom: 4 }}>
      <defs><linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor={primary} stopOpacity={.22} /><stop offset="100%" stopColor={primary} stopOpacity={.03} />
      </linearGradient></defs>
      <CartesianGrid vertical={false} stroke="var(--ui-border)" strokeOpacity={.55} />
      <XAxis {...axis} dataKey="label" minTickGap={25} interval="preserveStartEnd" />
      <YAxis {...axis} width={54} allowDecimals={false} tickFormatter={value => compact.format(value)} />
      <Tooltip {...tooltip} cursor={guides} trigger="hover" />
      {kind === "area" && <Area {...props} stroke={primary} fill={`url(#${gradient})`} strokeWidth={2} type="monotone" activeDot={activeDot} />}
      {kind === "line" && <Line {...props} stroke={primary} strokeWidth={2} type="monotone" dot={false} activeDot={activeDot} />}
      {kind === "bar" && <Bar {...props} radius={[4, 4, 0, 0]} fill={primary} maxBarSize={38} />}
      {previousLabel && <Line {...motion} animationDuration={duration} dataKey="previous" name={previousLabel}
        stroke="var(--ui-muted)" strokeDasharray="5 5" strokeWidth={2} dot={false} />}
    </ComposedChart>
  </ResponsiveContainer>;
}

export function BarRank({ rows, label, choose, selected }: {
  rows: ChartRow[]; label: string; choose: (id: string) => void; selected?: string;
}) {
  const duration = useDuration(rows);
  return <div className="relative h-full">
    <ResponsiveContainer width="100%" height="100%" debounce={60}>
      <BarChart data={rows} layout="vertical" accessibilityLayer title={label} margin={{ right: 22, left: 3 }}>
        <CartesianGrid horizontal={false} stroke="var(--ui-border)" strokeOpacity={.55} />
        <XAxis {...axis} type="number" allowDecimals={false} tickFormatter={value => compact.format(value)} />
        <YAxis {...axis} dataKey="label" type="category" width={123} interval={0} tickFormatter={shortTitle} />
        <Tooltip {...tooltip} cursor={{ fill: "var(--color-hover)" }} />
        <Bar {...motion} animationDuration={duration} dataKey="value" name={label} fill={primary}
          shape={rankShape} onClick={entry => { if (entry.payload?.id) choose(entry.payload.id); }} className="cursor-pointer">
          {rows.map(row => <Cell key={row.id} fill={row.id === selected ? "var(--ui-text)" : primary} />)}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
    <div className="absolute left-0 top-0 flex flex-col">
      {rows.map(row => <button key={row.id} type="button" className="sr-only focus:not-sr-only focus:rounded focus:bg-card focus:p-1"
        aria-pressed={selected === row.id} onClick={() => choose(row.id)}>{row.label}: {chartNumber.format(row.value ?? 0)}</button>)}
    </div>
  </div>;
}

function DonutSector({ isActive, ...shape }: PieSectorShapeProps) {
  return <Sector {...shape} outerRadius={(shape.outerRadius ?? 0) + (isActive ? 5 : 0)}
    className="dashboard-chart-mark cursor-pointer" />;
}
const donutShape = (props: PieSectorShapeProps) => <DonutSector {...props} />;

export function DonutShare({ rows, label, choose, selected, singleAsNumber }: {
  rows: ChartRow[]; label: string; choose: (id: string) => void; selected?: string; singleAsNumber?: boolean;
}) {
  const duration = useDuration(rows);
  const [active, setActive] = useState<string>();
  const visible = rows.filter(row => row.value);
  const total = rows.reduce((sum, row) => sum + (row.value ?? 0), 0);
  const current = rows.find(row => row.id === (active ?? selected));
  const percent = new Intl.NumberFormat("id-ID", { style: "percent", maximumFractionDigits: 1 });
  return <div className="flex h-full min-w-0 flex-col items-stretch gap-1 sm:gap-2">
    <div className="relative min-h-0 flex-1">
      {(!singleAsNumber || visible.length !== 1) && <ResponsiveContainer width="100%" height="100%">
        <PieChart accessibilityLayer title={label}>
          <Tooltip {...tooltip} />
          <Pie {...motion} animationDuration={duration} data={visible} dataKey="value" nameKey="label" startAngle={90}
            endAngle={-270} innerRadius="62%" outerRadius="85%" paddingAngle={visible.length > 1 ? 2 : 0} shape={donutShape}
            onMouseEnter={entry => setActive(entry.payload?.id)} onMouseLeave={() => setActive(undefined)}
            onClick={entry => { if (entry.payload?.id) choose(entry.payload.id); }}>
            {visible.map(row => <Cell key={row.id} fill={row.color ?? primary} />)}
          </Pie>
        </PieChart>
      </ResponsiveContainer>}
      <div className="pointer-events-none absolute inset-0 grid place-content-center text-center">
        <span className="text-lg font-bold tabular-nums">{chartNumber.format(current?.value ?? total)}</span>
      </div>
    </div>
    <div className="max-h-[8rem] overflow-auto">
      {rows.map(row => <button key={row.id} type="button" aria-pressed={row.id === selected}
        className="flex w-full min-w-0 items-center gap-2 rounded px-2 py-1 text-left text-xs hover:bg-[var(--color-hover)] focus-visible:outline-focus aria-pressed:bg-[var(--color-hover)]"
        onFocus={() => setActive(row.id)} onBlur={() => setActive(undefined)} onClick={() => choose(row.id)}>
        <span className="size-2.5 shrink-0 rounded-full" style={{ background: row.color ?? primary }} aria-hidden />
        <span className="flex-1 truncate" title={row.label}>{row.label}</span>
        <span className="shrink-0 tabular-nums">{chartNumber.format(row.value ?? 0)} · {percent.format(total ? (row.value ?? 0) / total : 0)}</span>
      </button>)}
    </div>
  </div>;
}
