"use client";

import { useId, useMemo, useState } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, Rectangle, ResponsiveContainer, Sector, Tooltip, XAxis, YAxis, matchByDataKey, useIsTooltipActive, type BarShapeProps, type PieSectorShapeProps } from "recharts";
import { formatPerformanceDate, performanceNumber, performancePercentSummary, type PerformanceMetric, type PerformancePosition, type performanceReport } from "./performance-data";

type Report = ReturnType<typeof performanceReport>;
type SlotLabels = Record<PerformancePosition, string>;
const color = (position: PerformancePosition) => `var(--ads-chart-${position})`;
const primary = "var(--ui-primary)";
const tick = { fill: "var(--ui-muted)", fontSize: 11 };
const shortDate = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", timeZone: "UTC" });

const seriesMotion = { isAnimationActive: "auto", animationEasing: "ease-out" } as const;
const matchDate = matchByDataKey("date");
const matchPosition = matchByDataKey("position");
const grid = { vertical: false, stroke: "var(--ui-border)", strokeOpacity: 0.55 };

function useChartDuration(input: unknown) {
  const [animation, setAnimation] = useState({ input, duration: 600 });
  if (animation.input !== input) {
    setAnimation({ input, duration: 300 });
    return 300;
  }
  return animation.duration;
}

function PlacementBar({ isActive, ...rectangle }: BarShapeProps) {
  const hasActiveBar = useIsTooltipActive();
  return <Rectangle {...rectangle} radius={[4, 4, 0, 0]} className="ads-chart-bar"
    data-active={isActive} opacity={hasActiveBar && !isActive ? 0.6 : 1} />;
}

const tip = {
  contentStyle: { background: "var(--ui-surface)", borderColor: "var(--ui-border)", borderRadius: 8, color: "var(--ui-text)", whiteSpace: "normal" } as const,
  itemStyle: { color: "var(--ui-text)" },
  ...seriesMotion,
  animationDuration: 150,
};

export function Trend({ report, metric, label, lowData }: { report: Report; metric: PerformanceMetric; label: string; lowData: string }) {
  const gradient = useId();
  const rows = useMemo(() => report.daily.map(row => ({ ...row, value: row[metric] })), [report, metric]);
  const duration = useChartDuration(rows);
  return <div className="ads-chart-height min-w-0" data-testid="ads-performance-trend-chart">
    <ResponsiveContainer width="100%" height="100%" debounce={60}>
      <AreaChart data={rows} margin={{ top: 10, right: 23, bottom: 4, left: 4 }} accessibilityLayer title={label}>
        <defs>
          <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={primary} stopOpacity={0.2} />
            <stop offset="100%" stopColor={primary} stopOpacity={0.025} />
          </linearGradient>
        </defs>
        <CartesianGrid {...grid} />
        <XAxis dataKey="date" tick={tick} tickLine={false} axisLine={false} minTickGap={24}
          interval="preserveStartEnd" tickFormatter={day => shortDate.format(new Date(day + "T00:00:00Z"))} />
        <YAxis width={64} tick={tick} tickLine={false} axisLine={false} allowDecimals={metric === "ctr"}
          tickFormatter={value => metric === "ctr" ? new Intl.NumberFormat("id-ID", { style: "percent", maximumFractionDigits: 1 }).format(value)
            : new Intl.NumberFormat("id-ID", { notation: "compact" }).format(value)} />
        <Tooltip {...tip} cursor={{ stroke: "var(--ui-muted)", strokeDasharray: "4 4" }} labelFormatter={value => formatPerformanceDate(String(value))}
          formatter={(value, _name, item) => {
            const views = report.daily.find(day => day.date === item.payload?.date)?.views;
            const note = metric === "ctr" && views !== null && views !== undefined && views < 100 ? ` · ${lowData}` : "";
            return [performanceNumber(metric, Number(value)) + note, label];
          }} />
        <Area {...seriesMotion} animationDuration={duration} animationMatchBy={matchDate}
          dataKey="value" name={label} type="monotone" stroke={primary} strokeWidth={2} fill={`url(#${gradient})`}
          dot={rows.filter(row => row.value !== null).length === 1 ? { r: 3 } : false}
          activeDot={{ r: 6, fill: primary, stroke: "var(--ui-surface)", strokeWidth: 2 }} connectNulls={false} />
      </AreaChart>
    </ResponsiveContainer>
  </div>;
}

const placementShape = (props: BarShapeProps) => <PlacementBar {...props} />;

export function Placements({ report, labels, views }: { report: Report; labels: SlotLabels; views: string }) {
  const rows = useMemo(() => report.positions.map(row => ({ ...row, label: labels[row.position] })), [report, labels]);
  const duration = useChartDuration(report);
  return <div className="ads-chart-height min-w-0" data-testid="ads-performance-position-chart">
    <ResponsiveContainer width="100%" height="100%" debounce={60}>
      <BarChart data={rows} margin={{ top: 10, right: 10, bottom: 4, left: 2 }} accessibilityLayer title={views}>
        <CartesianGrid {...grid} />
        <XAxis dataKey="label" tick={tick} tickLine={false} axisLine={false} interval={0} />
        <YAxis width={48} tick={tick} tickLine={false} axisLine={false} allowDecimals={false}
          tickFormatter={value => new Intl.NumberFormat("id-ID", { notation: "compact" }).format(value)} />
        <Tooltip {...tip} cursor={{ fill: "var(--ui-surface-2)" }}
          formatter={value => [performanceNumber("views", Number(value)), views]} />
        <Bar {...seriesMotion} animationDuration={duration} animationMatchBy={matchPosition}
          dataKey="views" name={views} maxBarSize={44} shape={placementShape} activeBar={placementShape}>
          {rows.map(row => <Cell key={row.position} fill={color(row.position)} />)}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  </div>;
}

export function Share({ report, labels, views }: { report: Report; labels: SlotLabels; views: string }) {
  const [highlight, setHighlight] = useState<PerformancePosition>();
  const [touchInput, setTouchInput] = useState(false);
  const segments = useMemo(() => report.positions.filter(row => row.views > 0)
    .map(row => ({ ...row, label: labels[row.position] })), [report, labels]);
  const duration = useChartDuration(report);
  const selected = segments.some(row => row.position === highlight) ? highlight : undefined;
  const sectorShape = ({ isActive, ...sector }: PieSectorShapeProps) => {
    const isSelected = selected === sector.payload?.position && selected !== undefined;
    return <Sector {...sector} className="ads-chart-sector" data-active={isActive || isSelected}
      style={{ transformOrigin: `${sector.cx}px ${sector.cy}px` }} fillOpacity={selected && !isSelected && !isActive ? 0.28 : 1} />;
  };
  return <div>
    <div className="relative ads-chart-height min-w-0" data-testid="ads-performance-share-chart"
      onPointerDown={event => setTouchInput(event.pointerType === "touch")}
      onPointerMove={event => setTouchInput(event.pointerType === "touch")}>
      <ResponsiveContainer width="100%" height="100%" debounce={60}>
        <PieChart accessibilityLayer title={views}>
          <Pie {...seriesMotion} animationDuration={duration} animationMatchBy={matchPosition}
            data={segments} dataKey="views" nameKey="label" innerRadius="59%" outerRadius="86%" paddingAngle={2}
            startAngle={90} endAngle={-270} stroke="var(--ui-surface)" shape={sectorShape} activeShape={true}>
            {segments.map(row => <Cell key={row.position} fill={color(row.position)} />)}
          </Pie>
          <Tooltip {...tip} trigger={touchInput ? "click" : "hover"} formatter={(value, name) => [
            `${performanceNumber("views", Number(value))} · ${performanceNumber("ctr", Number(value) / report.totals.views)}`, name,
          ]} />
        </PieChart>
      </ResponsiveContainer>
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 grid place-content-center text-center">
        <strong className="text-xl tabular-nums">{performanceNumber("views", report.totals.views)}</strong>
        <span className="text-xs text-muted">{views}</span>
      </div>
    </div>
    <ul className="grid grid-cols-2 gap-1">
      {segments.map(row => <li key={row.position}>
        <button type="button" title={`${row.label}: ${performanceNumber("views", row.views)} ${views}`}
          aria-pressed={highlight === row.position} onClick={() => setHighlight(highlight === row.position ? undefined : row.position)}
          className="flex min-h-11 w-full items-center gap-2 rounded px-1.5 text-left text-xs hover:bg-ui-surface-2 aria-pressed:bg-ui-surface-2">
          <span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{ background: color(row.position) }} />
          <span>{row.label}</span><span className="ml-auto tabular-nums">{performancePercentSummary(row.views / report.totals.views)}</span>
        </button>
      </li>)}
    </ul>
  </div>;
}
