"use client";
import Image from "next/image";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/dialog";
import { field, request } from "../client";
import type { MediaAsset } from "./upload";

export function MediaPicker({ open, onOpenChange, kind, title = "Pilih media", onSelect }:
  { open: boolean; onOpenChange: (open: boolean) => void; kind: "image" | "video" | "audio" | "file"; title?: string; onSelect: (asset: MediaAsset) => void }) {
  const [q, setQuery] = useState("");
  const [items, setItems] = useState<MediaAsset[]>([]);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  useEffect(() => {
    if (!open) return;
    let active = true;
    const timer = setTimeout(() => {
      request<MediaAsset[]>("/api/admin/media?" + new URLSearchParams({ kind, q, ...(kind === "file" ? { pdf: "true" } : {}), limit: "24", page: String(page) }))
        .then((result) => { if (active) { setItems(result); setError(""); } })
        .catch((reason: Error) => { if (active) setError(reason.message); });
    }, 180);
    return () => { active = false; clearTimeout(timer); };
  }, [open, kind, q, page]);

  return <Modal title={title} description="Pilih aset yang sudah selesai diproses." open={open} onOpenChange={onOpenChange}>
    <label className="block">Cari media<input className={field} value={q} onChange={(e) => { setQuery(e.target.value); setPage(1); }} /></label>
    {error && <p role="alert">{error}</p>}
    <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
      {items.map((asset) => {
        const label = asset.originalName ?? asset.id;
        return <li key={asset.id}><Button className="h-full w-full flex-col items-stretch justify-start overflow-hidden whitespace-normal p-0 text-left"
          variant="outline" title={label} disabled={asset.status !== "ready"} onClick={() => { onSelect(asset); onOpenChange(false); }}>
          {kind === "image" && asset.url && <span className="relative aspect-video w-full bg-paper">
            <Image src={asset.url} alt="" fill sizes="160px" unoptimized className="object-cover" />
          </span>}
          <span className="break-all p-2">{label}{asset.status !== "ready" && " · " + asset.status}</span>
        </Button></li>;
      })}
    </ul>
    {!items.length && !error && <p className="mt-3 text-muted">Tidak ada media.</p>}
    <div className="mt-3 flex gap-2">
      {page > 1 && <Button variant="outline" onClick={() => setPage(page - 1)}>Sebelumnya</Button>}
      {items.length === 24 && <Button variant="outline" onClick={() => setPage(page + 1)}>Berikutnya</Button>}
    </div>
  </Modal>;
}
