import { DashboardLoading } from "../ui/dashboard-loading";
import { ExternalLink, SquarePen } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { Pagination } from "@/components/ui/pagination";
import { Table } from "@/components/ui/surface";
import { jakartaDay } from "@/lib/public-engagement";
import { statsFilter } from "@/lib/stats-input";
import { publicationStats } from "@/server/services/publication-stats";
import type { Actor } from "@/server/auth/session";
import { OverviewError, OverviewText } from "../overview-state";
import { StatusBadge } from "../status-badge";
import { Tooltip } from "../ui/feedback";
import { adminActor, Workspace } from "../workspace";
import { PublicationStats } from "./panel";

const labels = { published: "Terbit", scheduled: "Terjadwal", draft: "Draf", archived: "Arsip" };
const number = new Intl.NumberFormat("id-ID");
const calendar = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeZone: "UTC" });

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [actor, params] = await Promise.all([adminActor(), searchParams]);
  const filter = statsFilter.safeParse(params).data ?? {};
  return <Workspace title="Stats">
    <Suspense fallback={<DashboardLoading bodyOnly page="stats" />}>
      <StatsOverview actor={actor} filter={filter} />
    </Suspense>
  </Workspace>;
}

async function StatsOverview({ actor, filter }: { actor: Actor; filter: Parameters<typeof publicationStats>[1] }) {
  const data = await publicationStats(actor, filter).catch(() => null);
  if (!data) return <OverviewError page="stats" />;
  const { rows, ...stats } = data;
  const [year, month] = jakartaDay(new Date()).split("-");
  return (
    <PublicationStats stats={stats} currentYear={year} currentMonth={month} filter={filter}>
      <p className="text-sm text-muted">{number.format(stats.total)} artikel · Waktu dalam WIB</p>
      {rows.length > 0 ? <div role="region" aria-label="Detail Artikel" tabIndex={0}
        className="min-w-0 rounded-card focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus [&_tbody_tr:hover]:bg-[var(--color-hover)]">
        <Table><thead><tr>
          {["Judul", "Tanggal", "Jam tayang", "Kategori", "Status", "Views", "Pembaca", "Aksi"].map(heading =>
            <th key={heading} scope="col" className="text-center">{heading}</th>)}
        </tr></thead><tbody>
          {rows.map(({ id, title, date, time, category, status, permalink, views, readers }) => {
            const published = status === "published";
            const label = published ? "Buka artikel" : "Buka editor";
            const ActionIcon = published ? ExternalLink : SquarePen;
            return <tr key={id}>
              <td className="min-w-40 text-left [overflow-wrap:anywhere]">{title}</td>
              <td className="whitespace-nowrap text-center">{calendar.format(new Date(date))}</td>
              <td className="text-center">{status === "draft" ? "-" : time}</td>
              <td className="text-left">{category || "-"}</td>
              <td className="text-center"><StatusBadge tone={published ? "green" : status === "scheduled" ? "blue" : "gray"}>{labels[status]}</StatusBadge></td>
              <td className="text-center tabular-nums"><span className="block">{number.format(views)}</span>
                {!!stats.maxViews && <progress aria-label={"Views relatif untuk " + title} className="mx-auto block w-20 accent-accent" value={views} max={stats.maxViews} />}
              </td>
              <td className="text-center tabular-nums">{number.format(readers)}</td>
              <td className="text-center">
                <div className="inline-block">
                  <Tooltip label={label}>
                    <Link className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-accent focus-visible:outline-focus dark:text-slate-300 dark:hover:bg-slate-800"
                      href={published ? "/p/" + permalink : "/admin/posts/" + id}
                      rel={published ? "noopener noreferrer" : undefined} aria-label={`${label} ${title}`}>
                      <ActionIcon size={16} aria-hidden="true" />
                    </Link>
                  </Tooltip>
                </div>
              </td>
            </tr>;
          })}
      </tbody></Table></div> : <p data-testid="stats-detail-empty" className="rounded-md bg-[var(--color-surface-muted)] p-4 text-sm text-muted">
        <OverviewText id="Tidak ada artikel yang cocok. Coba ubah filter atau kata kunci." en="No matching articles. Try changing the filters or search term." />
      </p>}
      <Pagination total={stats.total} page={stats.page} itemLabel="artikel" href={(page) => "?" + new URLSearchParams({ ...filter, page: String(page) })} />
    </PublicationStats>
  );
}
