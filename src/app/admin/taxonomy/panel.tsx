"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { DataPopup, DeleteActions, RowAction, SelectAll, SortMenu, TableHeading } from "../data-controls";
import { Modal } from "@/components/ui/dialog";
import { Table } from "@/components/ui/surface";
import type { TaxonomyKind, TaxonomySort } from "@/lib/article-input";
import { ApiError, field, formText, request } from "../client";

import { useUndoDelete } from "../undo-delete";
import { useConfirmDelete } from "../confirm-delete";

type Row = { id: string; label: string; slug: string; description: string | null; sortOrder: number | null; articleCount: number };
const postFilter = { categories: "categoryId", tags: "tagId", series: "seriesId" } satisfies Record<TaxonomyKind, string>;
const pageSize = 25;
const sorts = [["name", "Nama A–Z"], ["name-desc", "Nama Z–A"], ["slug", "Slug A–Z"]] as const;
const labels = { categories: "Kategori", tags: "Tag", series: "Seri" } satisfies Record<TaxonomyKind, string>;
export function TaxonomyPanel({ kind, rows, q, sort, allowed, canRestorePreset }: { kind: TaxonomyKind; rows: Row[]; q: string; sort: TaxonomySort; allowed: boolean; canRestorePreset: boolean }) {
  const router = useRouter();
  const [edit, setEdit] = useState<Row | null>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [selection, setSelection] = useState<string[]>([]);
  const [hidden, setHidden] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const [message, setMessage] = useState("");
  const removal = useUndoDelete();
  const { confirmDelete, confirmation } = useConfirmDelete();
  const locked = busy || removal.waiting;
  const items = rows.filter(({ id }) => !hidden.includes(id));
  const currentPage = Math.min(page, Math.ceil(items.length / pageSize) || 1);
  const offset = (currentPage - 1) * pageSize;
  const allSelected = !!items.length && selection.length === items.length;

  function apply(search: string, order: string) {
    const query = new URLSearchParams({ tab: kind, ...(search && { q: search }), ...(order !== "name" && { sort: order }) });
    router.replace("/admin/taxonomy?" + query, { scroll: false });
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

  return <div className="space-y-4">
    <div className="flex flex-wrap justify-between gap-3">
      <div className="flex gap-2">{(Object.keys(labels) as TaxonomyKind[]).map((item) =>
        <Button asChild key={item} variant={kind === item ? "default" : "outline"}>
          <Link href={"/admin/taxonomy?tab=" + item} aria-current={kind === item ? "page" : undefined}>{labels[item]}</Link>
        </Button>)}</div>
      <div className="ml-auto flex flex-wrap justify-end gap-2">
        <DataPopup label="Filter" icon="filter" disabled={locked}>{(close) => <form key={q} className="space-y-3" onSubmit={(event) => {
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
        {canRestorePreset && <Button variant="outline" disabled={locked} onClick={async () => {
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
        {allowed && <Button disabled={locked} onClick={() => { setError(""); setEdit(null); }}><Icon name="plus" />Tambah {labels[kind].toLowerCase()}</Button>}
      </div>
    </div>
    {error && edit === undefined && <p role="alert">{error}</p>}
    {message && <p role="status">{message}</p>}
    <div className="flex flex-wrap items-center gap-2">
      {allowed && <DeleteActions count={selection.length} disabled={locked} empty={!items.length} permanent total={items.length} itemLabel="item taksonomi"
        onSelected={() => queue(selection)} onAll={() => queue(items.map(({ id }) => id))} />}
      <span className="ml-auto rounded-full border border-rule bg-card px-3 py-1 text-sm text-muted">{items.length} item</span>
    </div>
    <Table><thead><tr>
      {allowed && <th scope="col" aria-label="Seleksi"><SelectAll checked={allSelected} partial={!!selection.length}
        disabled={locked || !items.length} onChange={() => setSelection(allSelected ? [] : items.map(({ id }) => id))} /></th>}
      <TableHeading icon="orderedList">No.</TableHeading><TableHeading icon="folder">Nama</TableHeading>
      <TableHeading icon="link">Slug</TableHeading><TableHeading icon="articles">Deskripsi</TableHeading>
      <TableHeading icon="taskList">Jumlah Artikel</TableHeading><TableHeading icon="options">Actions</TableHeading>
    </tr></thead>
      <tbody>{items.slice(offset, offset + pageSize).map((item, index) => <tr key={item.id}>
        {allowed && <td><input type="checkbox" aria-label={`Pilih ${item.label}`} className="size-4 accent-accent"
          disabled={locked} checked={selection.includes(item.id)} onChange={(event) => {
            setSelection(event.target.checked ? [...selection, item.id] : selection.filter((id) => id !== item.id));
          }} /></td>}
        <td className="tabular-nums">{offset + index + 1}</td><td>{item.label}</td><td>{item.slug}</td>
        <td className="min-w-28 whitespace-pre-wrap break-words">{item.description || "—"}</td>
        <td className="tabular-nums">{item.articleCount}</td>
        <td><div className="flex gap-0.5">
          <RowAction icon="preview" href={`/admin/posts?${postFilter[kind]}=${item.id}`} label={`Lihat artikel ${item.label}`} />
          {allowed && <>
            <RowAction icon="edit" label={`Edit ${item.label}`} disabled={locked} onClick={() => { setError(""); setEdit(item); }} />
            <RowAction icon="trash" label={`Hapus ${item.label}`} disabled={locked} onClick={() => {
              confirmDelete({ description: `Hapus permanen ${item.label}?`, onConfirm: () => queue([item.id]) });
            }} />
          </>}
        </div></td>
      </tr>)}</tbody></Table>
    {!items.length && <p className="text-muted">{q ? "Tidak ada hasil untuk filter ini." : "Belum ada " + labels[kind].toLowerCase() + "."}</p>}
    {items.length > pageSize && <nav aria-label="Halaman taksonomi" className="flex gap-2">
      <Button variant="outline" disabled={locked || currentPage === 1} onClick={() => setPage(currentPage - 1)}>Sebelumnya</Button>
      <Button variant="outline" disabled={locked || offset + pageSize >= items.length} onClick={() => setPage(currentPage + 1)}>Berikutnya</Button>
    </nav>}
    {confirmation}
    {removal.toast}
    <Modal open={edit !== undefined} onOpenChange={(open) => { if (!open) setEdit(undefined); }}
      title={edit ? "Ubah " + labels[kind].toLowerCase() : "Tambah " + labels[kind].toLowerCase()} description="Atur nama dan slug untuk pengelompokan artikel.">
      <form method="post" className="space-y-3" key={edit?.id ?? kind} onSubmit={save}>
        <label className="block">Nama<input className={field} name="label" required defaultValue={edit?.label} maxLength={kind === "tags" ? 60 : kind === "categories" ? 100 : 150} /></label>
        <label className="block">Slug<input className={field} name="slug" defaultValue={edit?.slug} placeholder="Otomatis dari nama" pattern="[a-z0-9]+(-[a-z0-9]+)*" maxLength={80} /></label>
        {kind !== "tags" && <label className="block">Deskripsi<textarea className={field} name="description" defaultValue={edit?.description ?? ""} maxLength={2000} /></label>}
        {kind === "categories" && <label className="block">Urutan<input className={field} name="sortOrder" type="number" defaultValue={edit?.sortOrder ?? 0} min={-32768} max={32767} /></label>}
        {error && <p role="alert">{error}</p>}
        <Button type="submit" disabled={busy}>Simpan</Button>
      </form>
    </Modal>
  </div>;
}
