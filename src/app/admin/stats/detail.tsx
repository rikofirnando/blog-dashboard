"use client";

import { ArrowDown, ArrowDownUp, ArrowUp, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, ExternalLink, SquarePen } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { SingleSelect } from "@/components/ui/single-select";
import { pageWindow } from "@/lib/pagination";
import type { publicationStats } from "@/server/services/publication-stats";
import { useDashboardEnglish } from "../language";
import { StatusBadge } from "../status-badge";
import { Tooltip } from "../ui/feedback";

type Row = Awaited<ReturnType<typeof publicationStats>>["rows"][number];
type Filter = Parameters<typeof publicationStats>[1];
type Sort = "date" | "views" | "readers";
const statusLabels = {
  published: ["Terbit", "Published"], scheduled: ["Terjadwal", "Scheduled"],
  draft: ["Draf", "Draft"], archived: ["Arsip", "Archived"],
};

export function StatsDetail({ rows, filter, maxViews, total, size, page, start, end, totalPages }: {
  rows: Row[]; filter: Filter; maxViews: number; total: number;
  size: number; page: number; start: number; end: number; totalPages: number;
}) {
  const en = useDashboardEnglish();
  const router = useRouter();
  const locale = en ? "en-US" : "id-ID";
  const number = new Intl.NumberFormat(locale);
  const calendar = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" });
  const sort = filter.sort ?? "date";
  const columns: { label: string; sortBy?: Sort; numeric?: boolean }[] = [
    { label: en ? "Title" : "Judul" },
    { label: en ? "Date & time (WIB)" : "Tanggal & jam (WIB)", sortBy: "date" },
    { label: en ? "Category" : "Kategori" },
    { label: "Status" },
    { label: en ? "Views" : "Tayangan", sortBy: "views", numeric: true },
    { label: en ? "Readers" : "Pembaca", sortBy: "readers", numeric: true },
    { label: en ? "Action" : "Aksi" },
  ];

  function href(next: Partial<Filter> & { pageSize?: string }) {
    const params = new URLSearchParams({ ...filter, pageSize: String(size), page: "1", ...next });
    return "/admin/stats?" + params;
  }

  function rowContent(row: Row) {
    const { id, title, date, time, category, status, permalink, views, readers } = row;
    const published = status === "published";
    const label = published ? (en ? "View article" : "Lihat artikel") : "Edit";
    const ActionIcon = published ? ExternalLink : SquarePen;
    return [
      <span key="title" className="font-semibold [overflow-wrap:anywhere]">{title}</span>,
      <time key="date" dateTime={status === "draft" ? date : `${date}T${time}+07:00`}>
        <span className="block whitespace-nowrap">{calendar.format(new Date(date))}</span>
        {status !== "draft" && <span className="text-xs tabular-nums text-muted">{time} WIB</span>}
      </time>,
      <span key="category" className="[overflow-wrap:anywhere]">{!category || category.trim().toLowerCase() === "uncategorized"
        ? (en ? "Uncategorized" : "Tanpa kategori") : category}</span>,
      <StatusBadge key="status" tone={published ? "green" : status === "scheduled" ? "blue" : "gray"}>{statusLabels[status][en ? 1 : 0]}</StatusBadge>,
      <span key="views" className="flex items-center justify-end gap-2 tabular-nums">
        {number.format(views)}
        {maxViews > 0 && <span aria-hidden="true" className="h-1.5 w-8 shrink-0 overflow-hidden rounded-full bg-[var(--color-surface-muted)]">
          <span className="block h-full rounded-full bg-accent" style={{ width: `${100 * views / maxViews}%` }} />
        </span>}
      </span>,
      <span key="readers" className="tabular-nums">{number.format(readers)}</span>,
      <div key="action" className="inline-block">
        <Tooltip label={label}>
          <Link href={published ? "/p/" + permalink : "/admin/posts/" + id}
            rel={published ? "noopener noreferrer" : undefined} aria-label={`${label}: ${title}`}
            className="inline-flex size-9 items-center justify-center rounded-lg border border-rule bg-card text-ink hover:border-accent hover:text-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus">
            <ActionIcon size={16} aria-hidden="true" />
          </Link>
        </Tooltip>
      </div>,
    ];
  }

  return <>
    {rows.length ? <>
      <div role="region" aria-labelledby="stats-detail-title" tabIndex={0}
        className="hidden max-h-[min(34rem,65dvh)] overflow-y-auto rounded-card border border-rule focus-visible:outline-focus lg:block">
        <table className="w-full table-fixed border-separate border-spacing-0 text-left text-sm">
          <thead className="sticky top-0 z-[1] bg-card">
            <tr>{columns.map(({ label, sortBy, numeric }, index) => {
              const active = sortBy && (sort === sortBy || sort === sortBy + "-asc");
              const ascending = active && sort.endsWith("-asc");
              const SortIcon = active ? ascending ? ArrowUp : ArrowDown : ArrowDownUp;
              const next = sortBy && (active && !ascending ? `${sortBy}-asc` as const : sortBy);
              const width = ["w-[22%]", "w-[18%]", "w-[15%]", "w-[11%]", "w-[14%]", "w-[11%]", "w-[9%]"][index];
              return <th key={label} scope="col" aria-sort={active ? ascending ? "ascending" : "descending" : undefined}
                className={`${width} border-b border-rule px-2.5 py-2 font-semibold ${numeric || index === 6 ? "text-right" : "text-left"}`}>
                {next ? <Link href={href({ sort: next })} scroll={false} prefetch={false}
                  className={`inline-flex min-h-10 items-center gap-1 rounded-lg hover:text-accent focus-visible:outline-focus ${active ? "text-accent" : ""}`}>
                  {label}<SortIcon size={14} aria-hidden="true" className="shrink-0" />
                </Link> : label}
              </th>;
            })}</tr>
          </thead>
          <tbody>{rows.map(row => <tr key={row.id} data-selected={row.id === filter.article} className="hover:bg-[var(--color-hover)] data-[selected=true]:bg-[var(--color-hover)]">
            {rowContent(row).map((cell, index) => <td key={columns[index].label}
              className={`border-b border-rule px-2.5 py-2.5 last:pr-2 ${index >= 4 ? "text-right" : "text-left"}`}>{cell}</td>)}
          </tr>)}</tbody>
        </table>
      </div>
      <ul className="grid gap-6 lg:hidden" aria-labelledby="stats-detail-title">
        {rows.map(row => {
          const [title, date, category, status, views, readers, action] = rowContent(row);
          return <li key={row.id} data-selected={row.id === filter.article} className="min-w-0 rounded-card border border-rule bg-[var(--color-surface-muted)] p-5 text-sm data-[selected=true]:border-accent">
            <div className="mb-4 flex items-start justify-between gap-4"><h3 className="min-w-0">{title}</h3>{action}</div>
            <dl className="grid grid-cols-2 gap-4">
              {[date, category, status, views, readers].map((value, index) => <div key={columns[index + 1].label} className="min-w-0">
                <dt className="mb-1.5 text-xs text-muted">{columns[index + 1].label}</dt>
                <dd className="w-fit max-w-full">{value}</dd>
              </div>)}
            </dl>
          </li>;
        })}
      </ul>
    </> : <p data-testid="stats-detail-empty" className="rounded-lg bg-[var(--color-surface-muted)] p-5 text-sm text-muted">
      {en ? "No matching articles. Try changing the filters or search term." : "Tidak ada artikel yang cocok. Coba ubah filter atau kata kunci."}
    </p>}
    <nav aria-label={en ? "Article pages" : "Halaman artikel"} className="flex flex-wrap items-center justify-between gap-4 text-sm">
      <p className="text-muted" role="status">
        {en ? "Showing" : "Menampilkan"} {number.format(start)}–{number.format(end)} {en ? "of" : "dari"} {number.format(total)}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <SingleSelect aria-label={en ? "Articles per page" : "Artikel per halaman"} variant="surface" value={String(size)}
          data-testid="stats-page-size-select" onValueChange={pageSize => router.replace(href({ pageSize }), { scroll: false })}>
          {[10, 25, 50].map(value => <option key={value} value={value}>{value} / {en ? "page" : "halaman"}</option>)}
        </SingleSelect>
        {totalPages > 1 && <div className="flex flex-wrap items-center gap-1">
          {[
            { icon: ChevronsLeft, target: 1, label: en ? "First page" : "Halaman pertama", disabled: page === 1 },
            { icon: ChevronLeft, target: page - 1, label: en ? "Previous page" : "Halaman sebelumnya", disabled: page === 1 },
            ...pageWindow(page, totalPages).map(target => ({
              target, label: typeof target === "number" ? `${en ? "Page" : "Halaman"} ${target}` : "",
            })),
            { icon: ChevronRight, target: page + 1, label: en ? "Next page" : "Halaman berikutnya", disabled: page === totalPages },
            { icon: ChevronsRight, target: totalPages, label: en ? "Last page" : "Halaman terakhir", disabled: page === totalPages },
          ].map(item => {
            const { target, label } = item;
            if (typeof target !== "number") return <span key={target} aria-hidden="true" className="px-1">…</span>;
            const Direction = "icon" in item ? item.icon : undefined;
            const current = !Direction && target === page;
            const classes = `h-10 min-w-10 rounded-lg px-2 ${current ? "border-accent text-accent" : ""}`;
            if ("disabled" in item && item.disabled && Direction) return <Button key={label} variant="outline"
              disabled aria-label={label} className={classes}><Direction size={16} aria-hidden="true" /></Button>;
            return <Button key={label} asChild variant="outline" className={classes}>
              <Link href={href({ page: String(target) })} prefetch={false} scroll={false}
                aria-label={label} title={Direction ? label : undefined} aria-current={current ? "page" : undefined}>
                {Direction ? <Direction size={16} aria-hidden="true" /> : number.format(target)}
              </Link>
            </Button>;
          })}
        </div>}
      </div>
    </nav>
  </>;
}
