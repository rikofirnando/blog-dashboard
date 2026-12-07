"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Card, Table } from "@/components/ui/surface";
import { exportFormats, type ExportFormat, type exportFilters } from "@/lib/export-input";
import type { z } from "zod";
import { ApiError, dateLabel, field } from "../client";
import { SelectAll, TableHeading } from "../data-controls";
import { StatusBadge } from "../status-badge";

const statuses = { published: "Terbit", draft: "Draf", scheduled: "Terjadwal", archived: "Arsip" } as const;
const tones = { published: "green", draft: "gray", scheduled: "amber", archived: "gray" } as const;
type Row = { id: string; title: string; permalink: string; status: string; categoryId: string | null; language: string; updatedAt: string };

export function ExportPanel({ rows, categories, filters, total, firstIndex }: {
  rows: Row[]; categories: { id: string; name: string }[]; filters: z.infer<typeof exportFilters>; total: number; firstIndex: number;
}) {
  const [format, setFormat] = useState<ExportFormat>("md");
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const visible = rows.map(({ id }) => id);
  const checked = visible.filter((id) => selected.includes(id));
  const allChecked = visible.length > 0 && checked.length === visible.length;
  const names = new Map(categories.map(({ id, name }) => [id, name]));

  async function download(all: boolean) {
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
    } catch (cause) {
      setError(cause instanceof ApiError && cause.code === "POST_NOT_FOUND"
        ? "Artikel tidak tersedia. Segarkan daftar, lalu pilih ulang." : "Artikel belum dapat diunduh. Coba lagi.");
    } finally { setBusy(false); }
  }

  return <>
    <Card>
      <form action="/admin/export" className="grid items-end gap-3 sm:grid-cols-[minmax(0,2fr)_1fr_1fr_auto]">
        <label className="text-sm font-medium">Cari judul atau permalink<input className={field} type="search" name="q" maxLength={100} defaultValue={filters.q} /></label>
        <label className="text-sm font-medium">Status<select className={field} name="status" defaultValue={filters.status ?? ""}>
          <option value="">Semua</option>{Object.entries(statuses).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select></label>
        <label className="text-sm font-medium">Kategori<select className={field} name="categoryId" defaultValue={filters.categoryId ?? ""}>
          <option value="">Semua</option>{categories.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
        </select></label>
        <Button type="submit" variant="outline"><Icon name="search" />Cari</Button>
      </form>
    </Card>
    <div className="flex flex-wrap items-end gap-2">
      <label className="text-sm font-medium">Format file<select className={field} value={format} disabled={busy}
        onChange={(event) => setFormat(event.target.value as ExportFormat)}>
        {Object.entries(exportFormats).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select></label>
      <Button disabled={busy || !selected.length} onClick={() => void download(false)}><Icon name="download" />Export Terpilih ({selected.length})</Button>
      <Button variant="outline" title="Unduh semua artikel yang cocok dengan filter" disabled={busy || !total}
        onClick={() => void download(true)}><Icon name="download" />Export Semua</Button>
      <span className="ml-auto self-center rounded-full border border-rule bg-card px-3 py-1 text-sm tabular-nums text-muted" role="status">
        {busy ? "Menyiapkan unduhan…" : `${selected.length} artikel dipilih`}
      </span>
    </div>
    {error && <p role="alert" className="text-sm text-[var(--color-danger)]">{error}</p>}
    <Table>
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
          <td className="tabular-nums">{firstIndex + index + 1}</td>
          <td><span className="font-semibold">{row.title}</span><span className="block break-all text-xs text-muted">/{row.permalink}</span></td>
          <td><StatusBadge tone={tones[status] ?? "gray"}>{statuses[status] ?? row.status}</StatusBadge></td>
          <td>{names.get(row.categoryId ?? "") ?? "—"}</td><td>{row.language.toUpperCase()}</td>
          <td className="whitespace-nowrap">{dateLabel(row.updatedAt)}</td>
        </tr>;
        })}
        {!rows.length && <tr><td colSpan={7} className="text-muted">Tidak ada artikel yang cocok.</td></tr>}
      </tbody>
    </Table>
  </>;
}
