import type { AdStats } from "@/lib/ads-input";

function clickThroughRate({ views, clicks }: AdStats[string]) {
  return views ? clicks / views : 0;
}

export function bannerPerformanceRows<Banner extends { id: string }>(banners: readonly Banner[], stats: AdStats) {
  return banners.map(banner => {
    const counts = stats[banner.id] ?? { views: 0, clicks: 0 };
    return { banner, ...counts, ctr: clickThroughRate(counts) };
  });
}

export function summarizePerformance(rows: readonly AdStats[string][]) {
  const totals = rows.reduce((sum, { views, clicks }) => ({
    views: sum.views + views,
    clicks: sum.clicks + clicks,
  }), { views: 0, clicks: 0 });
  return { ...totals, ctr: clickThroughRate(totals) };
}

export const performancePositions = ["top", "middle", "bottom", "right"] as const;
export type PerformancePosition = typeof performancePositions[number];
export type PerformanceMetric = "views" | "clicks" | "ctr";

type Counts = AdStats[string];
export type DailyPerformance = {
  startDate: string | null;
  daily: { date: string; partial: boolean; counts: Counts | null }[];
  banners: (Counts & { id: string; name: string; position: PerformancePosition })[];
  previous: Counts | null;
};

export function performanceReport(data: DailyPerformance) {
  const daily = data.daily.map(({ date, partial, counts }) => ({
    date, partial, views: counts?.views ?? null, clicks: counts?.clicks ?? null,
    ctr: counts ? clickThroughRate(counts) : null,
  }));
  const totals = summarizePerformance(data.daily.flatMap(day => day.counts ? [day.counts] : []));
  const ranking = data.banners.filter(row => row.views > 0 || row.clicks > 0)
    .map(row => ({ ...row, ctr: clickThroughRate(row) }))
    .sort((a, b) => b.views - a.views || b.clicks - a.clicks || a.name.localeCompare(b.name, "id-ID") || a.id.localeCompare(b.id))
    .slice(0, 8);
  const positions = performancePositions.map(position => ({
    position, ...summarizePerformance(data.banners.filter(row => row.position === position)),
  }));
  return { daily, totals, ranking, positions, previous: data.previous ? summarizePerformance([data.previous]) : null };
}

const numberFormat = new Intl.NumberFormat("id-ID");
const percentFormat = new Intl.NumberFormat("id-ID", { style: "percent", maximumFractionDigits: 6 });
const percentSummary = new Intl.NumberFormat("id-ID", { style: "percent", maximumFractionDigits: 2 });
export const performancePercentSummary = (value: number) => percentSummary.format(value);
export const performanceNumber = (metric: PerformanceMetric, value: number) =>
  (metric === "ctr" ? percentFormat : numberFormat).format(value);

export function performanceCsv(rows: readonly (readonly (string | number)[])[]) {
  return "\uFEFF" + rows.map(row => row.map(value => {
    const cell = String(value);
    const safe = typeof value === "string" && /^[\s\uFEFF]*[=+\-@]/u.test(cell) ? "'" + cell : cell;
    return '"' + safe.replaceAll('"', '""') + '"';
  }).join(",")).join("\r\n");
}

const date = new Intl.DateTimeFormat("id-ID", { dateStyle: "long", timeZone: "UTC" });

export function formatPerformanceDate(day: string) {
  return date.format(new Date(day + "T00:00:00Z"));
}
