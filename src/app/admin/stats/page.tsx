import Link from "next/link";
import { Suspense } from "react";
import { Pagination } from "@/components/ui/pagination";
import { Table } from "@/components/ui/surface";
import { jakartaDay } from "@/lib/public-engagement";
import { statsFilter } from "@/lib/stats-input";
import { publicationStats } from "@/server/services/publication-stats";
import type { Actor } from "@/server/auth/session";
import { OverviewError, OverviewLoading, OverviewText } from "../overview-state";
import { StatusBadge } from "../status-badge";
import { adminActor, Workspace } from "../workspace";
import { PublicationStats } from "./panel";

const labels = { published: "Terbit", scheduled: "Terjadwal", draft: "Draf", archived: "Arsip" };
const number = new Intl.NumberFormat("id-ID");
const calendar = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeZone: "UTC" });

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [actor, params] = await Promise.all([adminActor(), searchParams]);
  const filter = statsFilter.safeParse(params).data ?? {};
  return <Workspace actor={actor} title="Stats">
    <Suspense fallback={<OverviewLoading page="stats" />}>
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
        <th scope="col">Judul</th><th scope="col">Tanggal</th><th scope="col">Jam tayang</th><th scope="col">Kategori</th>
        <th scope="col">Status</th><th scope="col" className="text-right">Views</th><th scope="col" className="text-right">Pembaca</th><th scope="col">Aksi</th>
      </tr></thead><tbody>
        {rows.map(({ id, title, date, time, category, status, permalink, views, readers }) => <tr key={id}>
          <td className="min-w-40 [overflow-wrap:anywhere]">{title}</td><td className="whitespace-nowrap">{calendar.format(new Date(date))}</td>
          <td>{status === "draft" ? "-" : time}</td><td>{category || "-"}</td>
          <td><StatusBadge tone={status === "published" ? "green" : status === "scheduled" ? "blue" : "gray"}>{labels[status]}</StatusBadge></td>
          <td className="text-right tabular-nums"><span className="block">{number.format(views)}</span>
            {!!stats.maxViews && <progress aria-label={"Views relatif untuk " + title} className="ml-auto block w-20 accent-accent" value={views} max={stats.maxViews} />}
          </td><td className="text-right tabular-nums">{number.format(readers)}</td>
          <td><Link className="inline-flex min-h-11 items-center whitespace-nowrap text-accent underline focus-visible:outline-focus" href={status === "published" ? "/p/" + permalink : "/admin/posts/" + id}>
            Buka {status === "published" ? "artikel" : "editor"}
          </Link></td>
        </tr>)}
      </tbody></Table></div> : <p data-testid="stats-detail-empty" className="rounded-md bg-[var(--color-surface-muted)] p-4 text-sm text-muted">
        <OverviewText id="Tidak ada artikel yang cocok. Coba ubah filter atau kata kunci." en="No matching articles. Try changing the filters or search term." />
      </p>}
      <Pagination total={stats.total} page={stats.page} itemLabel="artikel" href={(page) => "?" + new URLSearchParams({ ...filter, page: String(page) })} />
    </PublicationStats>
  );
}
