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
