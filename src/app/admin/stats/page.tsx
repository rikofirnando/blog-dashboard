import { Suspense } from "react";
import { jakartaDay } from "@/lib/public-engagement";
import { statsFilter } from "@/lib/stats-input";
import { paginate } from "@/lib/pagination";
import { publicationDetail, publicationReport, resolveStatsFilter } from "@/server/services/publication-stats";
import type { Actor } from "@/server/auth/session";
import { OverviewError } from "../overview-state";
import { DashboardLoading } from "../ui/dashboard-loading";
import { adminActor, Workspace } from "../workspace";
import { StatsDetail } from "./detail";
import { statsPageSize } from "./page-window";
import { PublicationStats } from "./panel";
import "./charts.css";

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [actor, params] = await Promise.all([adminActor(), searchParams]);
  const today = jakartaDay(new Date());
  const filter = resolveStatsFilter(statsFilter.safeParse(params).data ?? {}, today);
  return <Workspace title="Stats">
    <Suspense fallback={<DashboardLoading bodyOnly page="stats" />}>
      <StatsOverview actor={actor} filter={filter} today={today} size={statsPageSize(params.pageSize)} />
    </Suspense>
  </Workspace>;
}

async function StatsOverview({ actor, filter, today, size }: {
  actor: Actor; filter: Parameters<typeof publicationDetail>[1]; today: string; size: number;
}) {
  const report = await publicationReport(actor, filter, today).catch(() => null);
  return <PublicationStats report={report} today={today} filter={filter}>
    <Suspense fallback={<div className="h-48 rounded-card bg-[var(--color-surface-muted)] motion-safe:animate-pulse" />}>
      <Detail actor={actor} filter={filter} size={size} />
    </Suspense>
  </PublicationStats>;
}

async function Detail({ actor, filter, size }: { actor: Actor; filter: Parameters<typeof publicationDetail>[1]; size: number }) {
  const requested = paginate(Number.MAX_SAFE_INTEGER, filter.page, size);
  const first = await publicationDetail(actor, filter, size, requested.start - 1).catch(() => null);
  if (!first) return <OverviewError page="stats" />;
  const display = paginate(first.total, filter.page, size);
  const rows = first.total && display.current !== requested.current
    ? await publicationDetail(actor, filter, size, display.start - 1).then(result => result.rows).catch(() => null)
    : first.rows;
  if (!rows) return <OverviewError page="stats" />;
  return <StatsDetail rows={rows} filter={filter} maxViews={first.maxViews} total={first.total}
    size={size} page={display.current} start={display.start} end={display.end} totalPages={display.totalPages} />;
}
