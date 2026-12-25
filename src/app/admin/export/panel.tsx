"use client";

import { SingleSelect } from "@/components/ui/single-select";
import { useState } from "react";
import { Icon } from "@/components/ui/icon";
import { Card } from "@/components/ui/surface";
import { exportFormats, type ExportFormat, type exportFilters } from "@/lib/export-input";
import type { z } from "zod";
import { ApiError, dateLabel, field } from "../client";
import { SelectAll, TableHeading } from "../data-controls";
import { Select } from "../ui/select";
import { Action } from "../ui/controls";
import { LoadState, toast } from "../ui/feedback";
import { CollectionTable } from "../ui/list";
import { useDashboardEnglish } from "../language";
import { StatusBadge } from "../status-badge";

const statuses = { published: "Terbit", draft: "Draf", scheduled: "Terjadwal", archived: "Arsip" } as const;
const tones = { published: "green", draft: "gray", scheduled: "amber", archived: "gray" } as const;
type Row = { id: string; title: string; permalink: string; status: string; categoryId: string | null; language: string; updatedAt: string };

export function ExportPanel({ rows, categories, filters, total, firstIndex }: {
  rows: Row[]; categories: { id: string; name: string }[]; filters: z.infer<typeof exportFilters>; total: number; firstIndex: number;
}) {
  const en = useDashboardEnglish();
  const [category, setCategory] = useState(filters.categoryId ?? "");
  const [format, setFormat] = useState<ExportFormat>("md");
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const visible = rows.map(({ id }) => id);
  const checked = visible.filter((id) => selected.includes(id));
  const allChecked = visible.length > 0 && checked.length === visible.length;
  const names = new Map(categories.map(({ id, name }) => [id, name]));

  async function download(all: boolean) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/admin/export", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(all ? { scope: "matching", filters, format } : { scope: "selected", ids: selected, format }),
      });
      if (!response.ok) throw new ApiError(response.status, (await response.json().catch(() => null))?.error ?? "REQUEST_FAILED");
      const file = await response.blob();
      const address = URL.createObjectURL(file);
      const link = document.createElement("a");
      link.href = address;
      link.download = response.headers.get("Content-Disposition")?.match(/filename="([^"]+)"/)?.[1] ?? "artikel." + format;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(address), 1000);
      toast({ message: en ? "Download started." : "Unduhan dimulai." });
    } catch (cause) {
      setError(cause instanceof ApiError && cause.code === "POST_NOT_FOUND"
        ? "Artikel tidak tersedia. Segarkan daftar, lalu pilih ulang." : "Artikel belum dapat diunduh. Coba lagi.");
    } finally { setBusy(false); }
  }

  return <>
    <Card>
      <form action="/admin/export" className="grid min-w-0 items-end gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_auto]">
        <label className="min-w-0 text-sm font-medium">Cari judul atau permalink<input className={field} type="search" name="q" maxLength={100} defaultValue={filters.q} /></label>
        <label className="min-w-0 text-sm font-medium">Status<SingleSelect className="mt-1 block min-w-0" name="status" defaultValue={filters.status ?? ""}>
          <option value="">Semua</option>{Object.entries(statuses).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </SingleSelect></label>
        <Select id="export-category-filter" label={en ? "Category" : "Kategori"} name="categoryId" values={[category]} onChange={([value]) => setCategory(value ?? "")}
          options={[{ value: "", label: en ? "All" : "Semua" }, ...categories.map(({ id, name }) => ({ value: id, label: name }))]} />
        <Action type="submit" variant="secondary" disabled={busy}><Icon name="search" />Cari</Action>
      </form>
    </Card>
    <Card className="space-y-3">
      <fieldset disabled={busy}>
        <legend className="mb-2 font-semibold">{en ? "File format" : "Format file"}</legend>
        <div className="flex flex-wrap gap-2">
          {Object.entries(exportFormats).map(([id, name]) => <label key={id}
            className="flex min-h-11 cursor-pointer items-center gap-2 rounded-control border border-rule px-3 has-[:checked]:border-accent has-[:checked]:bg-ui-surface-2">
            <input type="radio" name="format" value={id} checked={format === id} className="accent-accent"
              onChange={() => setFormat(id as ExportFormat)} />{name}
          </label>)}
        </div>
      </fieldset>
      <div className="flex flex-wrap items-center gap-2">
        <Action variant="secondary" disabled={!total} loading={busy} onClick={() => void download(true)}><Icon name="download" />Export Semua</Action>
        <p className="text-sm text-muted">{en ? "Exports every result matching the current filters." : "Mengunduh semua hasil yang cocok dengan filter aktif."}</p>
      </div>
      {busy && <p role="status" className="text-sm text-muted">{en ? "Preparing your download…" : "Menyiapkan unduhan…"}</p>}
      {error && <p role="alert" className="text-sm text-ui-danger">{error}</p>}
    </Card>
    {!rows.length && <LoadState empty={en ? "No matching articles on this page." : "Tidak ada artikel yang cocok di halaman ini."} />}
    {rows.length > 0 && <CollectionTable label={en ? "Articles to export" : "Artikel untuk export"}>
      <thead><tr>
        <th scope="col" className="w-10"><SelectAll checked={allChecked} partial={checked.length > 0}
          disabled={busy || !visible.length} label="Pilih Semua" onChange={() => setSelected(allChecked
            ? selected.filter((id) => !visible.includes(id)) : [...new Set([...selected, ...visible])])} /></th>
        <TableHeading icon="list">No.</TableHeading><TableHeading icon="articles">Artikel</TableHeading><TableHeading icon="filter">Status</TableHeading>
        <TableHeading icon="folder">Kategori</TableHeading><TableHeading icon="globe">Bahasa</TableHeading><TableHeading icon="calendar">Diubah</TableHeading>
      </tr></thead>
      <tbody>
        {rows.map((row, index) => {
          const status = row.status as keyof typeof statuses;
          return <tr key={row.id}>
          <td><input type="checkbox" aria-label={`Pilih ${row.title}`} className="size-4 accent-accent" disabled={busy} checked={selected.includes(row.id)}
            onChange={(event) => setSelected(event.target.checked ? [...selected, row.id] : selected.filter((id) => id !== row.id))} /></td>
          <td data-label="No." className="tabular-nums">{firstIndex + index + 1}</td>
          <td data-label="Artikel"><span className="font-semibold">{row.title}</span><span className="block break-all text-xs text-muted">/{row.permalink}</span></td>
          <td data-label="Status"><StatusBadge tone={tones[status] ?? "gray"}>{statuses[status] ?? row.status}</StatusBadge></td>
          <td data-label="Kategori">{names.get(row.categoryId ?? "") ?? "-"}</td><td data-label="Bahasa">{row.language.toUpperCase()}</td>
          <td data-label="Diubah">{dateLabel(row.updatedAt)}</td>
        </tr>;
        })}
      </tbody>
    </CollectionTable>}
    {selected.length > 0 && <div className="ui-bulk">
      <span role="status">{selected.length} {en ? "articles selected" : "artikel dipilih"}</span>
      <Action loading={busy} onClick={() => void download(false)}><Icon name="download" />Export Terpilih ({selected.length})</Action>
      <Action variant="ghost" disabled={busy} onClick={() => setSelected([])}>{en ? "Clear selection" : "Batal"}</Action>
    </div>}
  </>;
}
