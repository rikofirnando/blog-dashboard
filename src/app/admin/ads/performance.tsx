import { useState } from "react";
import { Card } from "@/components/ui/surface";
import { adSlots, type AdBanner, type AdStats } from "@/lib/ads-input";
import { useDashboardEnglish } from "../language";

export function BannerPerformance({ banners, stats }: { banners: AdBanner[]; stats: AdStats }) {
  const en = useDashboardEnglish();
  const [metric, setMetric] = useState<"clicks" | "views" | "ctr">("clicks");
  const rows = banners.map(b => {
    const { views, clicks } = stats[b.id] ?? { views: 0, clicks: 0 };
    return { ...b, views, clicks, ctr: views ? clicks * 100 / views : 0 };
  }).sort((a, b) => b[metric] - a[metric] || a.name.localeCompare(b.name));
  const positions = Object.entries(adSlots).map(([key, label]) => {
    const items = rows.filter(r => r.position === key);
    return { key, label, views: items.reduce((n, r) => n + r.views, 0), clicks: items.reduce((n, r) => n + r.clicks, 0) };
  });
  const max = Math.max(1, ...positions.flatMap(p => [p.views, p.clicks]));
  const bar = (value: number, maximum: number, color: string) => <div className="h-2 rounded-full bg-paper"><div
    className={"h-full rounded-full " + color} style={{ width: (maximum ? value / maximum * 100 : 0) + "%" }} /></div>;
  return <Card className="space-y-4" data-testid="ads-performance-card">
    <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-bold">{en ? "Banner performance" : "Peringkat performa banner"}</h2>
      <select aria-label={en ? "Rank by" : "Urutkan berdasarkan"} value={metric} onChange={e => setMetric(e.target.value as typeof metric)}>
        <option value="clicks">{en ? "Clicks" : "Klik"}</option><option value="views">{en ? "Views" : "Tayangan"}</option><option value="ctr">CTR %</option>
      </select></div>
    <p className="text-sm text-muted">{en ? "Based on cumulative totals." : "Berdasarkan total akumulasi."}</p>
    {rows.some(r => r.clicks || r.views) ? <div className="grid gap-6 lg:grid-cols-2">
      <ol className="space-y-2">{rows.map(r => <li key={r.id} className="rounded p-2 hover:bg-paper focus-visible:outline-focus" tabIndex={0}>
        <strong>{r.name} · {adSlots[r.position]}</strong><p className="text-sm tabular-nums">{r.clicks} {en ? "clicks" : "klik"} · {r.views} {en ? "views" : "tayangan"} · {r.ctr.toFixed(2)}% CTR</p>
        {bar(r[metric], rows[0][metric], "bg-accent")}</li>)}</ol>
      <section className="space-y-2"><h3 className="font-semibold">{en ? "By placement" : "Perbandingan per posisi"}</h3>
        {positions.map(p => <div key={p.key} className="rounded p-2 hover:bg-paper"><strong>{p.label}</strong>
          <p className="text-sm tabular-nums">{p.clicks} {en ? "clicks" : "klik"}</p>{bar(p.clicks, max, "bg-accent")}
          <p className="text-sm tabular-nums">{p.views} {en ? "views" : "tayangan"}</p>{bar(p.views, max, "bg-cyan-500")}
        </div>)}</section></div> : <p>{en ? "No impressions or clicks yet." : "Belum ada tayangan atau klik."}</p>}
  </Card>;
}
