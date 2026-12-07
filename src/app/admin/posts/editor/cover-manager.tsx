"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { field } from "../../client";
import { MediaPicker } from "../../media/media-picker";
import { uploadAsset, type MediaAsset } from "../../media/upload";
import type { Draft } from "./model";
import { ToolbarControl } from "./toolbar-controls";
import { ToolbarIcon } from "./toolbar-icons";

type CoverFields = Pick<Draft, "coverMediaId" | "coverAlt">;

export function CoverManager({ id, alt, editable, canUpload, onChange, onUploadState }:
  { id: CoverFields["coverMediaId"]; alt: CoverFields["coverAlt"]; editable: boolean; canUpload: boolean;
    onChange: (fields: Partial<CoverFields>) => void; onUploadState: (busy: boolean) => void }) {
  const [cover, setCover] = useState<MediaAsset>();
  const [gallery, setGallery] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const upload = useRef<HTMLInputElement>(null);
  const bulk = useRef<HTMLInputElement>(null);
  const uploading = useRef(false);
  const current = id && cover?.id === id ? cover : undefined;

  useEffect(() => {
    if (!id || current) return;
    const abort = new AbortController();
    fetch("/api/admin/media/" + id, { signal: abort.signal }).then(async (response) => {
      if (response.ok) return response.json() as Promise<MediaAsset>;
    }).then((asset) => { if (asset && !abort.signal.aborted) setCover(asset); }, () => {});
    return () => abort.abort();
  }, [id, current]);

  function select(asset: MediaAsset) {
    setCover(asset);
    onChange({ coverMediaId: asset.id, coverAlt: asset.altText });
  }

  async function add(input: HTMLInputElement) {
    const files = Array.from(input.files ?? []);
    input.value = "";
    if (!files.length || uploading.current || !editable || !canUpload) return;
    uploading.current = true;
    onUploadState(true);
    const failed: string[] = [];
    let uploaded = 0;
    setError("");
    try {
      for (const [index, file] of files.entries()) {
        setStatus(`Mengunggah gambar ${index + 1}/${files.length}…`);
        try {
          const asset = await uploadAsset(file, () => {});
          if (asset.kind !== "image") throw new Error("Pilih file gambar.");
          uploaded++;
          if (!input.multiple) select(asset);
        } catch (reason) {
          failed.push(file.name + " · " + (reason as Error).message);
        }
      }
      if (failed.length) setError(failed.join(" "));
      if (input.multiple && uploaded && !failed.length) setGallery(true);
    } finally {
      uploading.current = false;
      onUploadState(false);
      setStatus("");
    }
  }

  return <div className="space-y-2 border-t border-rule pt-3">
    <p className="font-semibold">Sampul</p>
    {current?.url && <div className="relative aspect-video overflow-hidden rounded-lg border border-rule bg-paper">
      <Image src={current.url} alt={alt ?? ""} fill sizes="(max-width: 1024px) 100vw, 19rem"
        unoptimized className="object-cover" />
    </div>}
    {id && <p className="break-all text-sm text-muted">{current?.originalName ?? "Gambar terpilih"}</p>}
    <div className="flex flex-wrap gap-1">
      {canUpload && <>
        <input ref={upload} type="file" accept="image/*,.heic,.heif" hidden onChange={(event) => void add(event.currentTarget)} />
        <input ref={bulk} type="file" accept="image/*,.heic,.heif" multiple hidden onChange={(event) => void add(event.currentTarget)} />
        <ToolbarControl variant="outline" label="Unggah sampul" disabled={!!status} onClick={() => upload.current?.click()}><ToolbarIcon name="publish" /></ToolbarControl>
        <ToolbarControl variant="outline" label="Unggah beberapa gambar" disabled={!!status} onClick={() => bulk.current?.click()}>
          <ToolbarIcon name="image" /><ToolbarIcon name="plus" small />
        </ToolbarControl>
      </>}
      <ToolbarControl variant="outline" label={id ? "Ganti sampul dari galeri" : "Pilih sampul dari galeri"}
        disabled={!!status} onClick={() => setGallery(true)}><ToolbarIcon name={id ? "edit" : "image"} /></ToolbarControl>
      {id && <ToolbarControl label="Hapus sampul" disabled={!!status}
        onClick={() => onChange({ coverMediaId: null, coverAlt: null })}><ToolbarIcon name="trash" /></ToolbarControl>}
    </div>
    {status && <p role="status" className="text-xs text-muted">{status}</p>}
    {error && <p role="alert" className="text-xs text-[var(--color-danger)]">{error}</p>}
    {id && <label className="grid min-w-0 gap-2">Alt text sampul<input className={field} maxLength={500}
      value={alt ?? ""} onChange={(event) => onChange({ coverAlt: event.target.value || null })} /></label>}
    {gallery && editable && <MediaPicker open onOpenChange={setGallery} kind="image" title="Galeri sampul" onSelect={select} />}
  </div>;
}
