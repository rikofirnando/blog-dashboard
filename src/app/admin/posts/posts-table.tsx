"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "../status-badge";
import { Icon } from "@/components/ui/icon";
import { publicationBatchLimit } from "@/lib/scheduler-input";
import { ScheduleDialog } from "./schedule-dialog";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { dashboardNumber } from "@/lib/dashboard-format";
import { CollectionTable } from "../ui/list";
import { LoadState } from "../ui/feedback";
import { useDashboardEnglish } from "../language";
import { Ellipsis, Trash2 } from "lucide-react";
import { Table } from "@/components/ui/surface";
import { BulkActionBar, bulkButtonClass, bulkDangerButtonClass, coverActionsClass, DataPopup, GridSelectAll, RowAction, SelectAll, TableHeading, type DataLayout } from "../data-controls";
import { useUndoDelete } from "../undo-delete";
import { useConfirmDelete } from "../confirm-delete";
import { dateLabel, request } from "../client";

export type PostListRow = {
  id: string; title: string; permalink: string; authorId: string | null; categoryId: string | null;
  status: string; version: number; language: string; updatedAt: string; coverUrl?: string; coverAlt?: string | null; views?: number; readers?: number;
};
const titles: Record<string, string> = { draft: "Draf", scheduled: "Terjadwal", published: "Terbit", archived: "Arsip" };
const bulkPageSize = 50;

export async function fetchPosts(filters: string, page: number, limit: number, signal?: AbortSignal) {
  const query = new URLSearchParams(filters);
  query.set("page", String(page));
  query.set("limit", String(limit));
  const response = await fetch("/api/admin/posts?" + query, { signal });
  if (!response.ok) throw new Error("Daftar artikel gagal dimuat.");
  return response.json() as Promise<PostListRow[]>;
}

export function PostsTable({ rows, authors = {}, categories = {}, trash = false, trashTotal, canDelete, canPublish, filters, total,
  onOpen, onRefresh, rowOffset = 0, view = "list", actorId, editAny, editOwn, hasFilters = true, canCreate }: {
  hasFilters?: boolean; canCreate?: boolean; total?: number; trashTotal?: number; rows: PostListRow[]; authors?: Record<string, string>; categories?: Record<string, string>;
  trash?: boolean; canDelete: boolean; canPublish?: boolean; filters: string; view?: DataLayout; actorId?: string; editAny?: boolean; editOwn?: boolean; rowOffset?: number; onOpen?: (id: string) => void; onRefresh?: () => void;
}) {
  const router = useRouter();
  const en = useDashboardEnglish();
  const canSchedule = canPublish && !trash && !onOpen;
  const canSelect = canDelete || canSchedule;
  const [scheduledPosts, setScheduledPosts] = useState<PostListRow[]>([]);
  const [matching, setMatching] = useState<PostListRow[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [hidden, setHidden] = useState<{ trash: boolean; ids: string[] }>();
  const [allSelected, setAllSelected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const { queue, waiting, toast } = useUndoDelete();
  const { confirmDelete, confirmation } = useConfirmDelete();
  const [selectionFilter, setSelectionFilter] = useState(filters);
  const activeFilter = useRef(filters);
  useEffect(() => { activeFilter.current = filters; }, [filters]);
  if (selectionFilter !== filters) {
    setSelectionFilter(filters);
    setSelected([]);
    setAllSelected(false);
    if (!waiting && !busy && hidden) setHidden(undefined);
  }
  const items = rows.filter((row) => hidden?.trash !== trash || !hidden.ids.includes(row.id));
  const deleteAllTotal = trash ? trashTotal ?? total : total;

  async function selectAll(removeAll = false) {
    if (allSelected && !removeAll) {
      setSelected([]);
      setAllSelected(false);
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const matches = new Map<string, PostListRow>();
      const scope = removeAll && trash ? "trash=true" : filters;
      for (let page = 1; page <= 10_000; page++) {
        const batch = await fetchPosts(scope, page, bulkPageSize);
        for (const row of batch) matches.set(row.id, row);
        if (batch.length < bulkPageSize) break;
      }
      if (activeFilter.current === filters) {
        if (removeAll) queueTrash([...matches.keys()], trash, true);
        else {
          setSelected([...matches.keys()]);
          if (canSchedule) setMatching([...matches.values()]);
          setAllSelected(matches.size > 0);
        }
      }
    } catch (error) { setMessage((error as Error).message); }
    finally { setBusy(false); }
  }

  async function batch(ids: string[], action: "trash" | "restore" | "delete") {
    setBusy(true);
    const failed: string[] = [];
    for (let offset = 0; offset < ids.length; offset += 6) {
      const group = ids.slice(offset, offset + 6);
      const result = await Promise.allSettled(group.map((id) => request(
        `/api/admin/posts/${id}${action === "restore" ? "/restore" : action === "delete" ? "?permanent=true" : ""}`,
        action === "restore" ? "POST" : "DELETE",
      )));
      group.forEach((id, index) => { if (result[index].status === "rejected") failed.push(id); });
    }
    if (action !== "restore") setHidden({ trash, ids: ids.filter((id) => !failed.includes(id)) });
    if (activeFilter.current === filters) {
      setSelected(failed);
      setAllSelected(false);
    }
    setMessage(`${ids.length - failed.length} selesai${failed.length ? `, ${failed.length} gagal` : ""}.`);
    setBusy(false);
    if (onRefresh) onRefresh();
    else router.refresh();
  }

  function queueTrash(ids: string[], permanent = false, confirmed = false) {
    if (!ids.length || waiting || busy) return;
    if (!confirmed) {
      const title = items.find((item) => item.id === ids[0])?.title;
      const label = ids.length === 1 && title ? `“${title}”` : ids.length + " artikel";
      confirmDelete({ description: `${permanent ? "Hapus permanen" : "Pindahkan ke Trash"} ${label}?`,
        onConfirm: () => queueTrash(ids, permanent, true) });
      return;
    }
    const previous = selected;
    const previousAll = allSelected;
    setHidden({ trash, ids });
    setSelected([]);
    setAllSelected(false);
    setMessage("");
    queue(permanent ? "Artikel akan dihapus permanen." : "Artikel akan dipindahkan ke Trash.", () => {
      void batch(ids, permanent ? "delete" : "trash");
    }, () => {
      setHidden(undefined);
      if (activeFilter.current === filters) {
        setSelected(previous);
        setAllSelected(previousAll);
      }
      setMessage("Penghapusan dibatalkan.");
    });
  }

  function openSchedule() {
    if (selected.length > publicationBatchLimit) {
      setMessage(`Pilih maksimal ${publicationBatchLimit} artikel per penjadwalan.`);
      return;
    }
    const byId = new Map([...matching, ...items].map((row) => [row.id, row]));
    const chosen = selected.flatMap((id) => byId.get(id) ?? []);
    if (chosen.length !== selected.length) {
      setMessage("Beberapa artikel tidak tersedia. Pilih ulang artikel untuk dijadwalkan.");
      return;
    }
    setScheduledPosts(chosen);
  }

  const checkbox = (row: PostListRow) => <input type="checkbox" aria-label={`Pilih ${row.title}`} className="size-4 accent-accent"
    checked={selected.includes(row.id)} disabled={busy || waiting} onChange={(event) => {
      setAllSelected(false);
      setSelected(event.target.checked ? [...selected, row.id] : selected.filter((id) => id !== row.id));
    }} />;
  const titleLink = (row: PostListRow) => onOpen ? <button type="button" className="text-left font-semibold text-accent hover:underline"
    onClick={() => onOpen(row.id)}>{row.title}</button>
    : <Link className="font-semibold text-accent hover:underline" href={`/admin/posts/${row.id}`}>{row.title}</Link>;
  function actions(row: PostListRow, compact = false) {
    const preview = <RowAction icon="preview" label={(en ? "View " : "Lihat ") + row.title} newTab
      href={!trash && row.status === "published" ? "/p/" + row.permalink : "/preview/article/" + row.id} />;
    const edit = <RowAction icon="edit" label={(en ? "Edit " : "Ubah ") + row.title} href={onOpen ? undefined : "/admin/posts/" + row.id}
      onClick={onOpen ? () => onOpen(row.id) : undefined} disabled={trash || !(editAny || (editOwn && row.authorId === actorId))} />;
    const remove = <RowAction icon={trash ? "restore" : "trash"} label={(trash ? (en ? "Restore " : "Pulihkan ") : (en ? "Delete " : "Hapus ")) + row.title}
      disabled={!canDelete || busy || waiting} onClick={() => trash ? void batch([row.id], "restore") : queueTrash([row.id])} />;
    const schedule = canSchedule && <RowAction icon="calendar" label={(en ? "Schedule " : "Jadwalkan ") + row.title}
      disabled={busy || waiting} onClick={() => setScheduledPosts([row])} />;
    if (!compact) return <div className="flex flex-wrap gap-0.5">{preview}{edit}{schedule}{remove}</div>;

    return <div className="flex items-center gap-1 whitespace-nowrap max-md:[&_a]:min-h-11 max-md:[&_button]:min-h-11">
      {trash ? remove : edit}
      <DataPopup label={(en ? "More actions for " : "Aksi lainnya untuk ") + row.title} triggerContent={<Ellipsis size={16} />}>
        {close => <div className="grid gap-1">
          <Button asChild variant="ghost" className="justify-start">
            <a href={!trash && row.status === "published" ? "/p/" + row.permalink : "/preview/article/" + row.id}
              target="_blank" rel="noopener noreferrer" onClick={close}><Icon name="preview" />{en ? "View" : "Lihat"}</a>
          </Button>
          {canSchedule && <Button variant="ghost" className="justify-start" disabled={busy || waiting}
            onClick={() => { close(); setScheduledPosts([row]); }}><Icon name="calendar" />{en ? "Schedule" : "Jadwalkan"}</Button>}
          {!trash && canDelete && <Button variant="ghost" className="justify-start" disabled={busy || waiting}
            onClick={() => { close(); queueTrash([row.id]); }}><Icon name="trash" />{en ? "Move to Trash" : "Pindahkan ke Sampah"}</Button>}
          {trash && canDelete && <Button variant="destructive" className="justify-start" disabled={busy || waiting}
            onClick={() => { close(); queueTrash([row.id], true); }}><Icon name="trash" />{en ? "Delete permanently" : "Hapus permanen"}</Button>}
        </div>}
      </DataPopup>
    </div>;
  }
  const status = (row: PostListRow) => <StatusBadge tone={row.status === "published" ? "green" : row.status === "scheduled" ? "blue" : "gray"}>
    {titles[row.status]}
  </StatusBadge>;
  const category = (row: PostListRow) => row.categoryId && categories[row.categoryId]
    ? <span className="rounded-full border border-rule bg-paper px-2 py-1 text-xs text-accent">{categories[row.categoryId]}</span> : "-";
  const metric = (value: number | undefined, icon: "preview" | "person") => <span className="inline-flex items-center justify-center gap-1.5 tabular-nums">
    <Icon name={icon} small />{dashboardNumber.format(value ?? 0)}
  </span>;
  const select = <SelectAll label={view === "grid" ? "Pilih Semua" : "Select All"} checked={allSelected} partial={!!selected.length}
    disabled={busy || waiting || (!items.length && !selected.length)} onChange={() => void selectAll()} />;
  const table = <><thead role="rowgroup"><tr role="row">{canSelect && <th scope="col" aria-label="Seleksi">{select}</th>}
    {onOpen && <TableHeading icon="orderedList">No.</TableHeading>}
    <TableHeading icon="articles">{en ? "Article" : "Artikel"}</TableHeading><TableHeading icon="taskList">Status</TableHeading>
    {!onOpen && <><TableHeading icon="folder">{en ? "Category" : "Kategori"}</TableHeading><TableHeading icon="person">{en ? "Author" : "Penulis"}</TableHeading>
      <TableHeading icon="preview" center>{en ? "Views" : "Tayangan"}</TableHeading>
      <TableHeading icon="person" center>{en ? "Readers" : "Pembaca"}</TableHeading></>}
    <TableHeading icon="calendar">{en ? "Updated" : "Diubah"}</TableHeading><TableHeading icon="options">{en ? "Actions" : "Aksi"}</TableHeading>
  </tr></thead>
    <tbody role="rowgroup">{items.map((row, index) => <tr key={row.id} role="row">
      {canSelect && <td role="cell">{checkbox(row)}</td>}
      {onOpen && <td role="cell" className="tabular-nums">{rowOffset + index + 1}</td>}
      <td role="cell"><div className="flex min-w-0 items-center gap-3">
        <div className="min-w-0 md:min-w-28">{titleLink(row)}<span className="block break-all font-mono text-xs text-muted">/{row.permalink}</span></div>
      </div></td>
      <td role="cell">{status(row)}</td>{!onOpen && <><td role="cell" data-label={en ? "Category" : "Kategori"}>{category(row)}</td>
        <td role="cell" data-label={en ? "Author" : "Penulis"}>{authors[row.authorId ?? ""] ?? "–"}</td>
        <td role="cell" data-label={en ? "Views" : "Tayangan"} className="text-center md:min-w-24">{metric(row.views, "preview")}</td>
        <td role="cell" data-label={en ? "Readers" : "Pembaca"} className="text-center md:min-w-24">{metric(row.readers, "person")}</td></>}
      <td role="cell" data-label={en ? "Updated" : "Diubah"}>{dateLabel(row.updatedAt)}</td>
      <td role="cell">{actions(row, !onOpen)}</td>
    </tr>)}</tbody>
  </>;
  return <div className="min-w-0 space-y-3">
    {(canSelect || total !== undefined) && <BulkActionBar testId={trash ? "trash-bulk-actions" : undefined} count={total} plain={!!onOpen}>
      {canSelect && view === "grid" && !onOpen && !trash && <GridSelectAll>{select}</GridSelectAll>}
      {canSchedule && <Button variant="outline" className={bulkButtonClass} disabled={!selected.length || busy || waiting} onClick={openSchedule}>
        <Icon name="calendar" />Jadwalkan Terpilih
      </Button>}
      {canDelete && <>
      {trash && <Button variant="outline" className={bulkButtonClass} disabled={!selected.length || busy || waiting}
        onClick={() => void batch(selected, "restore")}>
        <Icon name="restore" />{en ? "Restore selected" : "Pulihkan terpilih"}{selected.length > 0 ? ` (${selected.length})` : ""}
      </Button>}
      <Button variant="destructive" className={bulkDangerButtonClass} disabled={busy || waiting || !selected.length} onClick={() => {
        const operation = trash ? (en ? "Permanently delete" : "Hapus permanen") : (en ? "Move to Trash" : "Pindahkan ke Sampah");
        confirmDelete({ description: en ? `${operation} ${selected.length} selected item(s)?` : `${operation} ${selected.length} artikel terpilih?`,
          all: trash && selected.length > 1, onConfirm: () => queueTrash(selected, trash, true) });
      }}><Trash2 size={16} strokeWidth={1.8} aria-hidden="true" />{en ? "Delete selected" : "Hapus terpilih"}{selected.length > 0 ? ` (${selected.length})` : ""}</Button>
      <Button variant="destructive" className={bulkDangerButtonClass} disabled={busy || waiting || !(deleteAllTotal ?? items.length)} onClick={() => {
        const operation = trash ? (en ? "Permanently delete" : "Hapus permanen") : (en ? "Move to Trash" : "Pindahkan ke Sampah");
        const amount = deleteAllTotal === undefined ? (en ? "all items" : "semua item") : dashboardNumber.format(deleteAllTotal) + (en ? " item(s)" : " artikel");
        const scope = trash ? (en ? "in Trash, including items outside the current filter" : "di Sampah, termasuk di luar filter saat ini")
          : (en ? "across all filtered pages" : "pada hasil filter, termasuk di halaman lain");
        confirmDelete({ description: `${operation} ${amount} ${scope}?`,
          all: true, onConfirm: () => void selectAll(true) });
      }}><Trash2 size={16} strokeWidth={1.8} aria-hidden="true" />{en ? "Delete all" : "Hapus semua"}</Button>
      </>}
      {canSelect && view === "grid" && !onOpen && trash && <GridSelectAll>{select}</GridSelectAll>}
    </BulkActionBar>}
    {busy && <p role="status" className="text-muted">{en ? "Processing articles…" : "Memproses artikel…"}</p>}
    {message && <p role="status">{message}</p>}
    {items.length > 0 && (!onOpen && view === "grid" ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {items.map((row) => <article key={row.id} className="group relative overflow-hidden rounded-card border border-rule bg-card hover:border-accent">
        {canSelect && <span className="absolute left-2 top-2 z-10 rounded bg-card p-1">{checkbox(row)}</span>}
        <div className="relative aspect-video bg-paper">
          {row.coverUrl ? <Image src={row.coverUrl} alt={row.coverAlt ?? ""} fill unoptimized className="object-cover" />
            : <span aria-hidden="true" className="blog-cover-fallback flex size-full items-end p-4 font-display text-lg font-bold">{row.title}</span>}
          <div className={coverActionsClass}>{actions(row)}</div>
        </div>
        <div className="space-y-2 p-4">
          <h2 className="break-words">{titleLink(row)}</h2>
          <p className="flex flex-wrap items-center gap-2 text-sm text-muted">{status(row)} {category(row)} {dateLabel(row.updatedAt)}</p>
          <p className="text-sm text-muted">{row.views ?? 0} views · {row.readers ?? 0} pembaca</p>
        </div>
      </article>)}
    </div> : onOpen ? <Table>{table}</Table> : <CollectionTable label={en ? "Articles" : "Artikel"}>{table}</CollectionTable>)}
    {!items.length && <div className="rounded-panel border border-rule bg-card p-4" data-testid="posts-data-empty">
      <LoadState empty={hasFilters ? (en ? "No articles match these filters." : "Tidak ada artikel yang cocok dengan filter.")
        : trash ? (en ? "Trash is empty." : "Sampah artikel kosong.") : (en ? "No articles yet." : "Belum ada artikel.")}
        action={!hasFilters && !trash && canCreate && <Button asChild><Link href="/admin/posts/new">{en ? "Write article" : "Tulis artikel"}</Link></Button>} />
    </div>}
    {confirmation}
    {toast}
    {!!scheduledPosts.length && <ScheduleDialog posts={scheduledPosts} close={() => setScheduledPosts([])} onSaved={(count) => {
      setScheduledPosts([]);
      setSelected([]);
      setAllSelected(false);
      setMessage(`${count} artikel masuk Antrean Scheduler.`);
      router.refresh();
    }} />}
  </div>;
}
