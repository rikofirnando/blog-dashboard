"use client";

import { SingleSelect } from "@/components/ui/single-select";
import { useState } from "react";
import { Download, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/surface";
import { exportFormats, type ExportFormat, type exportFilters } from "@/lib/export-input";
import type { z } from "zod";
import { ApiError, dateLabel } from "../client";
import { SelectAll, TableHeading } from "../data-controls";
import { Action } from "../ui/controls";
import { LoadState, toast } from "../ui/feedback";
import { CollectionTable } from "../ui/list";
import { useDashboardEnglish } from "../language";
import { StatusBadge } from "../status-badge";

const filterLabel = "mb-1.5 block text-sm font-medium text-muted";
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
  const [pendingScope, setPendingScope] = useState<"matching" | "selected">();
  const busy = pendingScope !== undefined;
  const [error, setError] = useState("");
  const visible = rows.map(({ id }) => id);
  const checked = visible.filter((id) => selected.includes(id));
  const allChecked = visible.length > 0 && checked.length === visible.length;
  const names = new Map(categories.map(({ id, name }) => [id, name]));

  async function download(all: boolean) {
    if (busy) return;
    setPendingScope(all ? "matching" : "selected");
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
    } finally { setPendingScope(undefined); }
  }

  return <>
    <Card className="rounded-xl p-4 sm:p-5">
      <form data-tour="export-filters" action="/admin/export"
        className="grid min-w-0 grid-cols-1 items-end gap-x-3.5 gap-y-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.6fr)_minmax(180px,220px)_minmax(200px,240px)_auto]">
        <div className="min-w-0">
          <label htmlFor="export-query" className={filterLabel}>{en ? "Search title or permalink" : "Cari judul atau permalink"}</label>
          <input id="export-query" className="box-border block h-10 w-full rounded-lg border border-rule bg-card px-3 text-sm focus-visible:outline-focus" type="search" name="q" maxLength={100} defaultValue={filters.q}
            placeholder={en ? "Search title or permalink..." : "Cari judul atau permalink..."} />
        </div>
        <div className="min-w-0">
          <label htmlFor="export-status-filter" className={filterLabel}>Status</label>
          <SingleSelect id="export-status-filter" className="block text-sm" triggerClassName="!flex !border-rule enabled:hover:!border-accent" variant="surface" name="status" defaultValue={filters.status ?? ""}>
            <option value="">{en ? "All" : "Semua"}</option>
            {Object.entries(statuses).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </SingleSelect>
        </div>
        <div className="min-w-0">
          <label htmlFor="export-category-filter" className={filterLabel}>{en ? "Category" : "Kategori"}</label>
          <SingleSelect id="export-category-filter" className="block text-sm" triggerClassName="!flex !border-rule enabled:hover:!border-accent" variant="surface" name="categoryId"
            value={category} onValueChange={setCategory} searchable={categories.length >= 7} data-testid="export-category-filter-button">
            <option value="">{en ? "All" : "Semua"}</option>
            {categories.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </SingleSelect>
        </div>
        <Button type="submit" variant="outline" className="h-10 justify-self-start whitespace-nowrap rounded-lg px-4 duration-150" disabled={busy}>
          <Search size={16} aria-hidden="true" />{en ? "Search" : "Cari"}
        </Button>
      </form>
    </Card>
    <Card data-tour="export-actions" className="rounded-xl p-4 sm:p-5">
      <fieldset disabled={busy}>
        <legend className="mb-2.5 font-semibold">{en ? "File format" : "Format file"}</legend>
        <div className="flex flex-wrap gap-2.5">
          {Object.entries(exportFormats).map(([id, name]) => <label key={id}
            className="inline-flex min-h-[42px] cursor-pointer items-center gap-2.5 rounded-lg border border-rule bg-card px-3.5 text-sm transition-colors duration-150 hover:border-accent has-[:checked]:border-accent has-[:checked]:bg-accent/5 has-[:disabled]:cursor-not-allowed motion-reduce:transition-none">
            <input type="radio" name="format" value={id} checked={format === id} className="accent-accent"
              onChange={() => setFormat(id as ExportFormat)} />{name}
          </label>)}
        </div>
      </fieldset>
      <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-rule/70 pt-4">
        {selected.length > 0 && <Action className="h-10 whitespace-nowrap px-4" loading={pendingScope === "selected"} disabled={busy} onClick={() => void download(false)}>
          <Download size={16} aria-hidden="true" />Export Terpilih ({selected.length})
        </Action>}
        <Action variant={selected.length ? "secondary" : "primary"} className="h-10 whitespace-nowrap px-4"
          loading={pendingScope === "matching"} disabled={busy || !total} onClick={() => void download(true)}>
          <Download size={16} aria-hidden="true" />Export Semua
        </Action>
        <p className="text-sm text-muted">{en ? "Exports every result matching the current filters." : "Mengunduh semua hasil yang cocok dengan filter aktif."}</p>
        {selected.length > 0 && <Action variant="ghost" disabled={busy} onClick={() => setSelected([])}>{en ? "Clear selection" : "Batal"}</Action>}
      </div>
      {busy && <p role="status" className="text-sm text-muted">{en ? "Preparing your download…" : "Menyiapkan unduhan…"}</p>}
      {error && <p role="alert" className="text-sm text-ui-danger">{error}</p>}
    </Card>
    {!rows.length && <LoadState empty={en ? "No matching articles on this page." : "Tidak ada artikel yang cocok di halaman ini."} />}
    {rows.length > 0 && <CollectionTable scrollOnMobile data-tour="export-table" label={en ? "Articles to export" : "Artikel untuk export"}>
      <thead><tr>
        <th scope="col" className="w-11 text-center"><SelectAll checked={allChecked} partial={checked.length > 0}
          disabled={busy || !visible.length} label="Pilih Semua" onChange={() => setSelected(allChecked
            ? selected.filter((id) => !visible.includes(id)) : [...new Set([...selected, ...visible])])} /></th>
        <TableHeading center icon="list">No.</TableHeading><TableHeading center icon="articles">Artikel</TableHeading><TableHeading center icon="filter">Status</TableHeading>
        <TableHeading center icon="folder">Kategori</TableHeading><TableHeading center icon="globe">Bahasa</TableHeading><TableHeading center icon="calendar">Diubah</TableHeading>
      </tr></thead>
      <tbody>
        {rows.map((row, index) => {
          const status = row.status as keyof typeof statuses;
          return <tr key={row.id} className="transition-colors motion-reduce:transition-none">
          <td className="text-center"><input type="checkbox" aria-label={`Pilih ${row.title}`} className="size-4 accent-accent" disabled={busy} checked={selected.includes(row.id)}
            onChange={(event) => setSelected(event.target.checked ? [...selected, row.id] : selected.filter((id) => id !== row.id))} /></td>
          <td data-label="No." className="text-center tabular-nums">{firstIndex + index + 1}</td>
          <td data-label="Artikel" className="min-w-[260px] text-left"><span className="font-semibold">{row.title}</span><span className="block break-all text-xs text-muted">/{row.permalink}</span></td>
          <td data-label="Status" className="whitespace-nowrap text-center"><StatusBadge tone={tones[status] ?? "gray"}>{statuses[status] ?? row.status}</StatusBadge></td>
          <td data-label="Kategori" className="min-w-[160px] text-left">{names.get(row.categoryId ?? "") ?? "-"}</td><td data-label="Bahasa" className="whitespace-nowrap text-center">{row.language.toUpperCase()}</td>
          <td data-label="Diubah" className="whitespace-nowrap text-center tabular-nums">{dateLabel(row.updatedAt)}</td>
        </tr>;
        })}
      </tbody>
    </CollectionTable>}
  </>;
}
