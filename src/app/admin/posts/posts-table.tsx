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
import { Table } from "@/components/ui/surface";
import { coverActionsClass, DeleteActions, GridSelectAll, ItemsCount, RowAction, SelectAll, TableHeading, type DataLayout } from "../data-controls";
import { useUndoDelete } from "../undo-delete";
import { useConfirmDelete } from "../confirm-delete";
import { dateLabel, request } from "../client";
import { ToolbarControl } from "./editor/toolbar-controls";
import { ToolbarIcon } from "./editor/toolbar-icons";

export type PostListRow = {
  id: string; title: string; permalink: string; authorId: string | null; categoryId: string | null;
  status: string; version: number; language: string; updatedAt: string; coverUrl?: string; coverAlt?: string | null; views?: number; readers?: number;
};
const titles: Record<string, string> = { draft: "Draf", scheduled: "Terjadwal", published: "Terbit", archived: "Arsip" };

export async function fetchPosts(filters: string, page: number, limit: number, signal?: AbortSignal) {
  const query = new URLSearchParams(filters);
  query.set("page", String(page));
  query.set("limit", String(limit));
  const response = await fetch("/api/admin/posts?" + query, { signal });
  if (!response.ok) throw new Error("Daftar artikel gagal dimuat.");
  return response.json() as Promise<PostListRow[]>;
}

export function PostsTable({ rows, authors = {}, categories = {}, trash = false, canDelete, canPublish, filters, total,
  onOpen, onRefresh, rowOffset = 0, view = "list", actorId, editAny, editOwn }: {
  total?: number; rows: PostListRow[]; authors?: Record<string, string>; categories?: Record<string, string>;
  trash?: boolean; canDelete: boolean; canPublish?: boolean; filters: string; view?: DataLayout; actorId?: string; editAny?: boolean; editOwn?: boolean; rowOffset?: number; onOpen?: (id: string) => void; onRefresh?: () => void;
}) {
  const router = useRouter();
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
      for (let page = 1; page <= 10_000; page++) {
        const batch = await fetchPosts(filters, page, 100);
        for (const row of batch) matches.set(row.id, row);
        if (batch.length < 100) break;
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
    if (activeFilter.current === filters) setSelected(failed);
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
  const actions = (row: PostListRow) => <div className="flex gap-0.5">
    <RowAction icon="preview" label={`Lihat ${row.title}`} newTab
      href={!trash && row.status === "published" ? "/p/" + row.permalink : "/preview/article/" + row.id} />
    <RowAction icon="edit" label={`Edit ${row.title}`} href={onOpen ? undefined : "/admin/posts/" + row.id} onClick={onOpen ? () => onOpen(row.id) : undefined}
      disabled={trash || !(editAny || (editOwn && row.authorId === actorId))} />
    {canSchedule && <RowAction icon="calendar" label={`Jadwalkan ${row.title}`} disabled={busy || waiting}
      onClick={() => setScheduledPosts([row])} />}
    <RowAction icon={trash ? "restore" : "trash"} label={(trash ? "Pulihkan " : "Hapus ") + row.title}
      disabled={!canDelete || busy || waiting} onClick={() => trash ? void batch([row.id], "restore") : queueTrash([row.id])} />
  </div>;
  const status = (row: PostListRow) => <StatusBadge tone={row.status === "published" ? "green" : row.status === "scheduled" ? "amber" : "gray"}>
    {titles[row.status]}
  </StatusBadge>;
  const category = (row: PostListRow) => row.categoryId && categories[row.categoryId]
    ? <span className="rounded-full border border-rule bg-paper px-2 py-1 text-xs text-accent">{categories[row.categoryId]}</span> : "—";
  const metric = (value: number | undefined, icon: "preview" | "person") => <span className="inline-flex items-center gap-1.5 tabular-nums">
    <Icon name={icon} small />{value ?? 0}
  </span>;
  const select = <SelectAll label={view === "grid" ? "Pilih Semua" : "Select All"} checked={allSelected} partial={!!selected.length}
    disabled={busy || waiting || (!items.length && !selected.length)} onChange={() => void selectAll()} />;
  return <div className="space-y-3">
    {(canSelect || total !== undefined) && <div className="flex flex-wrap items-center gap-2">
      {canSelect && view === "grid" && !onOpen && <GridSelectAll>{select}</GridSelectAll>}
      {canSchedule && <Button variant="outline" disabled={!selected.length || busy || waiting} onClick={openSchedule}>
        <Icon name="calendar" />Jadwalkan Terpilih
      </Button>}
      {canDelete && <>
      {trash && <ToolbarControl label="Pulihkan terpilih" variant="outline" disabled={!selected.length || busy || waiting}
        onClick={() => void batch(selected, "restore")}><ToolbarIcon name="restore" /></ToolbarControl>}
      <DeleteActions count={selected.length} disabled={busy || waiting} empty={!(total ?? items.length)} permanent={trash} total={total} itemLabel="artikel"
        onSelected={() => queueTrash(selected, trash, true)} onAll={() => void selectAll(true)} />
      </>}
      {total !== undefined && <ItemsCount count={Math.max(0, total - (hidden?.trash === trash ? hidden.ids.length : 0))} />}
    </div>}
    {message && <p role="status">{message}</p>}
    {!onOpen && view === "grid" ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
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
    </div> : <Table><thead><tr>{canSelect && <th scope="col" aria-label="Seleksi">{select}</th>}
      {onOpen && <TableHeading icon="orderedList">No.</TableHeading>}
      <TableHeading icon="articles">Artikel</TableHeading><TableHeading icon="taskList">Status</TableHeading>
      {!onOpen && <><TableHeading icon="folder">Kategori</TableHeading><TableHeading icon="person">Penulis</TableHeading>
        <TableHeading icon="globe">Bahasa</TableHeading><TableHeading icon="preview">Views</TableHeading><TableHeading icon="person">Pembaca</TableHeading></>}
      <TableHeading icon="calendar">Diubah</TableHeading><TableHeading icon="options">Actions</TableHeading>
    </tr></thead>
      <tbody>{items.map((row, index) => <tr key={row.id} className="hover:bg-[var(--color-hover)]">
        {canSelect && <td>{checkbox(row)}</td>}
        {onOpen && <td className="tabular-nums">{rowOffset + index + 1}</td>}
        <td>{titleLink(row)}<span className="block break-all text-xs text-muted">/{row.permalink}</span></td>
        <td>{status(row)}</td>{!onOpen && <><td>{category(row)}</td>
          <td>{authors[row.authorId ?? ""] ?? "—"}</td><td>{row.language.toUpperCase()}</td><td>{metric(row.views, "preview")}</td><td>{metric(row.readers, "person")}</td></>}
        <td className="whitespace-nowrap">{dateLabel(row.updatedAt)}</td>
        <td>{actions(row)}</td>
      </tr>)}</tbody>
    </Table>}
    {!items.length && <p className="text-muted">Tidak ada artikel untuk filter ini.</p>}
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
