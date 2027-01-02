import { Suspense } from "react";
import { jakartaDay } from "@/lib/public-engagement";
import { statsFilter } from "@/lib/stats-input";
import { publicationStats } from "@/server/services/publication-stats";
import type { Actor } from "@/server/auth/session";
import { OverviewError } from "../overview-state";
import { DashboardLoading } from "../ui/dashboard-loading";
import { adminActor, Workspace } from "../workspace";
import { StatsDetail } from "./detail";
import { statsPageSize, statsPageWindow } from "./page-window";
import { PublicationStats } from "./panel";

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [actor, params] = await Promise.all([adminActor(), searchParams]);
  const filter = statsFilter.safeParse(params).data ?? {};
  return <Workspace title="Stats">
    <Suspense fallback={<DashboardLoading bodyOnly page="stats" />}>
      <StatsOverview actor={actor} filter={filter} size={statsPageSize(params.pageSize)} />
    </Suspense>
  </Workspace>;
}

async function loadStats(actor: Actor, filter: Parameters<typeof publicationStats>[1], size: number) {
  // The service returns fixed-size pages; assemble only the pages that intersect the UI window.
  const requested = statsPageWindow(Number.MAX_SAFE_INTEGER, filter.page, size).pages[0];
  const { rows: initialRows, ...stats } = await publicationStats(actor, { ...filter, page: String(requested) });
  const display = statsPageWindow(stats.total, filter.page, size);
  const pages = await Promise.all(display.pages.map(page => page === stats.page ? initialRows
    : publicationStats(actor, { ...filter, page: String(page) }).then(result => result.rows)));
  return { stats, display, rows: pages.flat().slice(display.offset, display.offset + size) };
}

async function StatsOverview({ actor, filter, size }: { actor: Actor; filter: Parameters<typeof publicationStats>[1]; size: number }) {
  const result = await loadStats(actor, filter, size).catch(() => null);
  if (!result) return <OverviewError page="stats" />;
  const { stats, display, rows } = result;
  const [year, month] = jakartaDay(new Date()).split("-");
  return (
    <PublicationStats stats={stats} currentYear={year} currentMonth={month} filter={filter}>
      <StatsDetail rows={rows} filter={filter} maxViews={stats.maxViews} total={stats.total}
        size={size} page={display.current} start={display.start} end={display.end} totalPages={display.totalPages} />
    </PublicationStats>
  );
}
