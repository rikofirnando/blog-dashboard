"use client";

import { BookOpen, FolderTree, Tag } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { BulkActionBar, collectionToolbarButton, collectionToolbarOutline, DataPopup, DeleteActions, RowAction, SelectAll, SortMenu, TableHeading } from "../data-controls";
import { Modal } from "@/components/ui/dialog";
import { dashboardNumber } from "@/lib/dashboard-format";
import { pageWindow } from "@/lib/pagination";
import { CollectionTable, FilterChips } from "../ui/list";
import { LoadState } from "../ui/feedback";
import { SegmentedTabs } from "../ui/animated-tabs";
import { useDashboardEnglish } from "../language";
import type { TaxonomyKind, TaxonomySort } from "@/lib/article-input";
import { ApiError, field, formText, request } from "../client";

import { useUndoDelete } from "../undo-delete";
import { useConfirmDelete } from "../confirm-delete";

type Row = { id: string; label: string; slug: string; description: string | null; sortOrder: number | null; articleCount: number };
const postFilter = { categories: "categoryId", tags: "tagId", series: "seriesId" } satisfies Record<TaxonomyKind, string>;
const pageSize = 25;
const sorts = [["name", "Nama A–Z"], ["name-desc", "Nama Z–A"], ["slug", "Slug A–Z"]] as const;
const labels = { categories: "Kategori", tags: "Tag", series: "Seri" } satisfies Record<TaxonomyKind, string>;
const icons = { categories: FolderTree, tags: Tag, series: BookOpen };
const englishLabels = { categories: "Categories", tags: "Tags", series: "Series" };

export function TaxonomyTabs({ kind }: { kind: TaxonomyKind }) {
  const en = useDashboardEnglish();
  return <SegmentedTabs data-tour="taxonomy-tabs" group="taxonomy-kind" label={en ? "Taxonomy type" : "Jenis taksonomi"} value={kind}
    items={(Object.keys(labels) as TaxonomyKind[]).map(id => ({
      id, icon: icons[id], label: en ? englishLabels[id] : labels[id], href: "/admin/taxonomy?tab=" + id,
    }))} />;
}

export function TaxonomyPanel({ kind, rows, q, sort, allowed, canRestorePreset }: { kind: TaxonomyKind; rows: Row[]; q: string; sort: TaxonomySort; allowed: boolean; canRestorePreset: boolean }) {
  const router = useRouter();
  const en = useDashboardEnglish();
  const editTrigger = useRef<HTMLElement | null>(null);
  const [pending, startTransition] = useTransition();
  const [edit, setEdit] = useState<Row | null>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [selection, setSelection] = useState<string[]>([]);
  const [hidden, setHidden] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const [message, setMessage] = useState("");
  const removal = useUndoDelete();
  const { confirmDelete, confirmation } = useConfirmDelete();
  const locked = busy || pending || removal.waiting;
  const items = rows.filter(({ id }) => !hidden.includes(id));
  const totalPages = Math.ceil(items.length / pageSize) || 1;
  const currentPage = Math.min(page, totalPages);
  const offset = (currentPage - 1) * pageSize;
  const allSelected = !!items.length && selection.length === items.length;

  function apply(search: string, order: string) {
    const query = new URLSearchParams({ tab: kind, ...(search && { q: search }), ...(order !== "name" && { sort: order }) });
    startTransition(() => router.replace("/admin/taxonomy?" + query, { scroll: false }));
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const slug = formText(form, "slug");
    setBusy(true);
    setError("");
    try {
      await request(`/api/admin/${kind}${edit ? "/" + edit.id : ""}`, edit ? "PATCH" : "POST", {
        [kind === "series" ? "title" : "name"]: formText(form, "label"),
        ...(slug && { slug }),
        ...(kind !== "tags" && { description: formText(form, "description") || null }),
        ...(kind === "categories" && { sortOrder: Number(formText(form, "sortOrder")) }),
      });
      setEdit(undefined);
      router.refresh();
    } catch (reason) { setError((reason as Error).message); }
    finally { setBusy(false); }
  }

  async function remove(ids: string[]) {
    setBusy(true);
    const failed: string[] = [];
    const errors = new Set<string>();
    for (const id of ids) {
      try { await request(`/api/admin/${kind}/${id}`, "DELETE"); }
      catch (reason) {
        failed.push(id);
        errors.add(reason instanceof ApiError && reason.code === "CATEGORY_IN_USE"
          ? "Kategori masih dipakai artikel terbit atau terjadwal." : (reason as Error).message);
      }
    }
    setHidden(ids.filter((id) => !failed.includes(id)));
    setSelection(failed);
    setMessage(`${ids.length - failed.length} dihapus${failed.length ? `, ${failed.length} gagal` : ""}.`);
    setError(Array.from(errors).join(" "));
    setBusy(false);
    router.refresh();
  }

  function queue(ids: string[]) {
    if (locked || !ids.length) return;
    const previous = selection;
    setSelection([]);
    setHidden(ids);
    setError("");
    setMessage("");
    removal.queue(`${ids.length} item taksonomi akan dihapus.`, () => void remove(ids), () => {
      setHidden([]);
      setSelection(previous);
    });
  }

  const label = en ? englishLabels[kind] : labels[kind];

  function openEditor(item: Row | null) {
    editTrigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setError("");
    setEdit(item);
  }

  return <div className="min-w-0 space-y-3">
    <div data-tour="taxonomy-toolbar" className="flex flex-wrap items-center justify-end gap-2">
        <DataPopup label="Filter" icon="filter" triggerClass={collectionToolbarOutline} disabled={locked}>{(close) => <form key={q} className="space-y-3" onSubmit={(event) => {
          event.preventDefault();
          apply(formText(new FormData(event.currentTarget), "q").trim(), sort);
          close();
        }}>
          <label className="block">Cari {labels[kind].toLowerCase()}<input className={field} name="q" type="search" defaultValue={q}
            placeholder="Nama atau slug" maxLength={100} /></label>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => { apply("", sort); close(); }}>Reset</Button>
            <Button type="submit">Terapkan</Button>
          </div>
        </form>}</DataPopup>
        <SortMenu value={sort} options={kind === "categories" ? [...sorts, ["position", "Urutan kategori"]] : sorts}
          onChange={(value) => apply(q, value)} disabled={locked} />
        {canRestorePreset && <Button variant="outline" className={collectionToolbarOutline} disabled={locked} onClick={async () => {
          setBusy(true);
          setError("");
          setMessage("");
          try {
            const result = await request<{ categoryCount: number; tagCount: number }>("/api/admin/taxonomy/preset", "POST", { preset: "it" });
            if (result.categoryCount || result.tagCount) setMessage("Preset IT dimuat.");
            router.refresh();
          } catch (reason) { setError((reason as Error).message); }
          finally { setBusy(false); }
        }}>Muat preset IT</Button>}
        {allowed && <Button className={collectionToolbarButton} disabled={locked} onClick={() => openEditor(null)}><Icon name="plus" />{en ? "Add" : "Tambah"} {label.toLowerCase()}</Button>}
    </div>
    <FilterChips filters={q ? [{ id: "q", label: q }] : []} remove={() => apply("", sort)} reset={() => apply("", "name")} />
    {(busy || pending) && <p role="status" className="text-muted">{en ? "Processing taxonomy…" : "Memproses taksonomi…"}</p>}
    {error && edit === undefined && <p role="alert" className="break-words text-[var(--ui-danger)]">{error}</p>}
    {message && <p role="status">{message}</p>}
    <BulkActionBar data-tour="taxonomy-bulk" testId="taxonomy-bulk-actions" count={items.length}>
      {allowed &&
        <DeleteActions showDeleteAll count={selection.length} disabled={locked} empty={!items.length} permanent total={items.length} itemLabel="item taksonomi"
          onSelected={() => queue(selection)} onAll={() => queue(items.map(({ id }) => id))} />
      }
    </BulkActionBar>
    {items.length > 0 && <CollectionTable label={label}><thead role="rowgroup"><tr role="row">
      {allowed && <th scope="col" aria-label="Seleksi"><SelectAll checked={allSelected} partial={!!selection.length}
        disabled={locked || !items.length} onChange={() => setSelection(allSelected ? [] : items.map(({ id }) => id))} /></th>}
      <TableHeading icon="folder">{en ? "Name" : "Nama"}</TableHeading>
      <TableHeading icon="link">Slug</TableHeading><TableHeading icon="articles">{en ? "Description" : "Deskripsi"}</TableHeading>
      <TableHeading icon="taskList" center>{en ? "Articles" : "Jumlah artikel"}</TableHeading>
      <TableHeading icon="options">{en ? "Actions" : "Aksi"}</TableHeading>
    </tr></thead>
      <tbody role="rowgroup">{items.slice(offset, offset + pageSize).map(item => {
        const href = `/admin/posts?${postFilter[kind]}=${item.id}`;
        return <tr key={item.id} role="row">
          {allowed && <td role="cell"><input type="checkbox" aria-label={`${en ? "Select" : "Pilih"} ${item.label}`} className="size-4 accent-accent"
            disabled={locked} checked={selection.includes(item.id)} onChange={(event) => {
              setSelection(event.target.checked ? [...selection, item.id] : selection.filter(id => id !== item.id));
            }} /></td>}
          <td role="cell" className="font-semibold">{item.label}</td>
          <td role="cell" data-label="Slug" className="font-mono text-xs text-muted">{item.slug}</td>
          <td role="cell" data-label={en ? "Description" : "Deskripsi"} className="min-w-28 whitespace-pre-wrap break-words">
            {item.description ? <details className="group">
              <summary aria-label={en ? "Toggle description" : "Buka atau tutup deskripsi"} className="ui-cell cursor-pointer text-muted focus-visible:outline-focus">
                <span className="group-open:hidden">{item.description}</span><span className="hidden group-open:inline">{en ? "Hide description" : "Tutup deskripsi"}</span>
              </summary>
              <p className="max-w-prose">{item.description}</p>
            </details> : "–"}
          </td>
          <td role="cell" data-label={en ? "Articles" : "Jumlah artikel"} className="text-center tabular-nums">
            <Link href={href} className="text-accent underline underline-offset-2 focus-visible:outline-focus">{dashboardNumber.format(item.articleCount)}</Link>
          </td>
          <td role="cell"><div className="flex flex-wrap gap-0.5 max-md:[&_a]:min-h-11 max-md:[&_button]:min-h-11">
            <RowAction icon="preview" href={href} label={(en ? "View articles for " : "Lihat artikel ") + item.label} />
            {allowed && <>
              <RowAction icon="edit" label={(en ? "Edit " : "Ubah ") + item.label} disabled={locked} onClick={() => openEditor(item)} />
              <RowAction icon="trash" label={(en ? "Delete " : "Hapus ") + item.label} disabled={locked} onClick={() => {
                confirmDelete({ description: en ? `Permanently delete ${item.label}? Linked articles: ${item.articleCount}.`
                  : `Hapus permanen ${item.label}? Jumlah artikel terkait: ${dashboardNumber.format(item.articleCount)}.`,
                  onConfirm: () => queue([item.id]) });
              }} />
            </>}
          </div></td>
        </tr>;
      })}</tbody></CollectionTable>}
    {!items.length && <div className="rounded-panel border border-rule bg-card p-4" data-testid="taxonomy-data-empty">
      <LoadState empty={q ? (en ? "No names or slugs match your search." : "Tidak ada nama atau slug yang cocok.")
        : (en ? "No items yet." : "Belum ada " + label.toLowerCase() + ".")}
        action={q ? <Button variant="outline" disabled={locked} onClick={() => apply("", sort)}>{en ? "Clear search" : "Hapus pencarian"}</Button>
          : allowed ? <Button disabled={locked} onClick={() => openEditor(null)}>{en ? "Add item" : "Tambah " + label.toLowerCase()}</Button> : undefined} />
    </div>}
    {totalPages > 1 && <nav aria-label={en ? "Taxonomy pages" : "Halaman taksonomi"} className="flex flex-wrap items-center gap-1">
      <span className="mr-auto">{offset + 1}–{Math.min(offset + pageSize, items.length)} {en ? "of" : "dari"} {dashboardNumber.format(items.length)}</span>
      <Button variant="outline" disabled={locked || currentPage === 1} onClick={() => setPage(currentPage - 1)}>{en ? "Previous" : "Sebelumnya"}</Button>
      {pageWindow(currentPage, totalPages).map(value => typeof value === "number" ?
        <Button key={value} variant={value === currentPage ? "default" : "ghost"} aria-current={value === currentPage ? "page" : undefined}
          disabled={locked} onClick={() => setPage(value)}>{value}</Button> : <span key={value}>…</span>)}
      <Button variant="outline" disabled={locked || currentPage === totalPages} onClick={() => setPage(currentPage + 1)}>{en ? "Next" : "Berikutnya"}</Button>
    </nav>}
    {confirmation}
    {removal.toast}
    <Modal drawer open={edit !== undefined} onOpenChange={(open) => { if (!open) setEdit(undefined); }}
      testId="taxonomy-editor-dialog" dismissible={!busy} returnFocus={() => editTrigger.current?.focus()}
      title={edit ? "Ubah " + labels[kind].toLowerCase() : "Tambah " + labels[kind].toLowerCase()} description="Atur nama dan slug untuk pengelompokan artikel.">
      <form method="post" className="space-y-3" key={edit?.id ?? kind} onSubmit={save}>
        <label className="block">Nama<input className={field} name="label" required defaultValue={edit?.label} maxLength={kind === "tags" ? 60 : kind === "categories" ? 100 : 150} /></label>
        <label className="block">Slug<input className={field} name="slug" defaultValue={edit?.slug} placeholder="Otomatis dari nama" pattern="[a-z0-9]+(-[a-z0-9]+)*" maxLength={80} /></label>
        {kind !== "tags" && <label className="block">Deskripsi<textarea className={field} name="description" defaultValue={edit?.description ?? ""} maxLength={2000} /></label>}
        {kind === "categories" && <label className="block">Urutan<input className={field} name="sortOrder" type="number" defaultValue={edit?.sortOrder ?? 0} min={-32768} max={32767} /></label>}
        {error && <p role="alert" className="break-words text-[var(--ui-danger)]">{error}</p>}
        <Button type="submit" disabled={busy}>Simpan</Button>
      </form>
    </Modal>
  </div>;
}
