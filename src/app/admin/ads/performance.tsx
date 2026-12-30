import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/surface";
import { adSlots, type AdBanner } from "@/lib/ads-input";
import { useDashboardEnglish } from "../language";
import { summarizePerformance } from "./performance-data";

const metrics = ["clicks", "views", "ctr"] as const;
type Metric = typeof metrics[number];
type Counts = Record<Metric, number>;
type PerformanceRow = Counts & { banner: Pick<AdBanner, "id" | "name" | "position"> };

const englishSlots = { top: "Top", middle: "Middle", bottom: "Bottom", right: "Right" };
const slots = ["top", "middle", "bottom", "right"] as const;

function Bar({ value, max }: { value: number; max: number }) {
  return <svg aria-hidden="true" className="block h-2 w-full rounded-full bg-paper ring-1 ring-inset ring-rule">
    <rect width={max ? (value / max * 100) + "%" : "0%"} height="100%" className="fill-accent" rx="4" />
  </svg>;
}

export function BannerPerformance({ rows }: { rows: readonly PerformanceRow[] }) {
  const en = useDashboardEnglish();
  const [metric, setMetric] = useState<Metric>("clicks");
  const labels = { clicks: en ? "Clicks" : "Klik", views: en ? "Views" : "Tayangan", ctr: "CTR %" };
  const slotLabels = en ? englishSlots : adSlots;
  const locale = en ? "en-US" : "id-ID";
  const integer = new Intl.NumberFormat(locale);
  const percent = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 2 });
  const format = (key: Metric, value: number) => (key === "ctr" ? percent : integer).format(value);
  const tooltip = (counts: Counts) => metrics.map(key => labels[key] + ": " + format(key, counts[key])).join(" · ");
  const ranked = [...rows].sort((a, b) => b[metric] - a[metric] || a.banner.name.localeCompare(b.banner.name, locale));
  const placements = slots.map(slot => ({
    slot,
    ...summarizePerformance(rows.filter(({ banner }) => banner.position === slot)),
  }));
  const placementMax = Math.max(...placements.map(row => row[metric]));
  const hasData = rows.some(({ clicks, views }) => clicks > 0 || views > 0);

  return <Card aria-labelledby="ads-performance-title" data-testid="ads-performance-card" className="!p-5">
    <details className="group">
      <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between gap-4 rounded-lg focus-visible:outline-focus [&::-webkit-details-marker]:hidden">
        <h2 id="ads-performance-title" className="font-display text-xl font-semibold">{en ? "Banner performance" : "Performa banner"}</h2>
        <ChevronDown size={16} aria-hidden="true" className="group-open:rotate-180" />
      </summary>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
        <p className="text-sm text-muted">{en ? "Based on cumulative totals" : "Berdasarkan total akumulasi"}</p>
      {hasData && <div role="group" aria-label={en ? "Performance metric" : "Metrik performa"}
        className="flex flex-wrap gap-1 rounded-lg border border-rule bg-paper p-1">
        {metrics.map(key => <Button key={key} className="h-10 rounded-lg px-2.5" variant={metric === key ? "default" : "ghost"}
          aria-pressed={metric === key} data-testid={`ads-performance-${key}-button`} onClick={() => setMetric(key)}>
          {labels[key]}
        </Button>)}
      </div>}
    </div>
    {hasData ? <div className="mt-5 grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <section aria-labelledby="ads-performance-ranking">
        <h3 id="ads-performance-ranking" className="mb-2 text-sm font-semibold">{en ? "Banner ranking" : "Peringkat banner"}</h3>
        <ol className="max-h-96 divide-y divide-rule overflow-y-auto px-1 [scrollbar-gutter:stable]"
          tabIndex={ranked.length > 4 ? 0 : undefined} aria-labelledby="ads-performance-ranking">
          {ranked.map(({ banner, ...counts }) => {
            const title = banner.name + " · " + slotLabels[banner.position];
            return <li key={banner.id} title={title + " — " + tooltip(counts)} className="space-y-2 px-2 py-3 hover:bg-paper">
              <div className="flex items-start justify-between gap-3 text-sm font-semibold">
                <span className="min-w-0 break-words">{title}</span>
                <span aria-hidden="true" className="shrink-0 tabular-nums text-accent">{format(metric, counts[metric])}</span>
              </div>
              <Bar value={counts[metric]} max={ranked[0][metric]} />
              <dl className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
                {metrics.map(key => <div key={key} className="flex gap-1">
                  <dt className="text-muted">{labels[key]}</dt><dd className="tabular-nums">{format(key, counts[key])}</dd>
                </div>)}
              </dl>
            </li>;
          })}
        </ol>
      </section>
      <section aria-labelledby="ads-performance-placements" className="border-t border-rule pt-4 xl:border-l xl:border-t-0 xl:pl-5 xl:pt-0">
        <h3 id="ads-performance-placements" className="mb-2 text-sm font-semibold">{en ? "By placement" : "Perbandingan per posisi"}</h3>
        <ul className="divide-y divide-rule">
          {placements.map(({ slot, ...counts }) => <li key={slot} title={tooltip(counts)} className="space-y-2 py-3">
            <div className="flex items-center justify-between gap-3 text-sm">
              <span>{slotLabels[slot]}</span>
              <span className="font-semibold tabular-nums text-accent">{format(metric, counts[metric])}</span>
            </div>
            <Bar value={counts[metric]} max={placementMax} />
          </li>)}
        </ul>
      </section>
    </div> : <p data-testid="ads-performance-empty-state" className="mt-4 rounded-lg border border-dashed border-rule bg-paper p-4 text-sm text-muted">
      {en ? "No impressions or clicks yet." : "Belum ada tayangan atau klik."}
    </p>}
    </details>
  </Card>;
}
