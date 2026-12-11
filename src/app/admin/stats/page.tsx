import Link from "next/link";
import { Pagination } from "@/components/ui/pagination";
import { Table } from "@/components/ui/surface";
import { jakartaDay } from "@/lib/public-engagement";
import { statsFilter } from "@/lib/stats-input";
import { publicationStats } from "@/server/services/publication-stats";
import { StatusBadge } from "../status-badge";
import { adminActor, Workspace } from "../workspace";
import { PublicationStats } from "./panel";

const labels = { published: "Terbit", scheduled: "Terjadwal", draft: "Draf", archived: "Arsip" };
const number = new Intl.NumberFormat("id-ID");
const calendar = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeZone: "UTC" });

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [actor, params] = await Promise.all([adminActor(), searchParams]);
  const filter = statsFilter.safeParse(params).data ?? {};
  const { rows, ...stats } = await publicationStats(actor, filter);
  const [year, month] = jakartaDay(new Date()).split("-");
  return <Workspace actor={actor} title="Stats">
    <PublicationStats stats={stats} currentYear={year} currentMonth={month} filter={filter}>
      <p className="text-sm text-muted">{number.format(stats.total)} artikel · Waktu dalam WIB</p>
      {rows.length > 0 && <Table><thead><tr>
        <th scope="col">Judul</th><th scope="col">Tanggal</th><th scope="col">Jam tayang</th><th scope="col">Kategori</th>
        <th scope="col">Status</th><th scope="col">Views</th><th scope="col">Pembaca</th><th scope="col">Aksi</th>
      </tr></thead><tbody>
        {rows.map(({ id, title, date, time, category, status, permalink, views, readers }) => <tr key={id}>
          <td>{title}</td><td className="whitespace-nowrap">{calendar.format(new Date(date))}</td>
          <td>{status === "draft" ? "—" : time}</td><td>{category || "—"}</td>
          <td><StatusBadge tone={status === "published" ? "green" : status === "scheduled" ? "amber" : "gray"}>{labels[status]}</StatusBadge></td>
          <td className="tabular-nums"><span className="block">{number.format(views)}</span>
            {!!stats.maxViews && <progress aria-label={"Views relatif untuk " + title} className="block w-20 accent-accent" value={views} max={stats.maxViews} />}
          </td><td className="tabular-nums">{number.format(readers)}</td>
          <td><Link className="whitespace-nowrap text-accent underline" href={status === "published" ? "/p/" + permalink : "/admin/posts/" + id}>
            Buka {status === "published" ? "artikel" : "editor"}
          </Link></td>
        </tr>)}
      </tbody></Table>}
      <Pagination total={stats.total} page={stats.page} itemLabel="artikel" href={(page) => "?" + new URLSearchParams({ ...filter, page: String(page) })} />
    </PublicationStats>
  </Workspace>;
}
