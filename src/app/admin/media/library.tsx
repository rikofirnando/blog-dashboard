"use client";
import Image from "next/image";
import Link from "next/link";
import Script from "next/script";
import { createElement, useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { audioFileAccept, documentFileAccept, imageFileAccept, videoFileAccept } from "@/lib/media-path";
import { Icon } from "@/components/ui/icon";
import { mediaMarkdown } from "@/lib/media-markdown";
import { mediaSortOptions } from "@/lib/media-input";
import { DataPopup, DeleteActions, GridSelectAll, ItemsCount, LayoutSwitch, RowAction, SelectAll, SortMenu, TableHeading } from "../data-controls";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/dialog";
import { Table } from "@/components/ui/surface";
import { ApiError, dateLabel, field, request } from "../client";
import { useUndoDelete } from "../undo-delete";
import { useConfirmDelete } from "../confirm-delete";
import { AudioControls, AudioDuration, durationLabel } from "./audio-card";
import { uploadAsset, type MediaAsset } from "./upload";

import { MediaTile, mediaSize, type LibraryItem } from "./media-tile";

type Summary = { kind: string; count: number; bytes: number }[];
const mediaFitKey = "riko-media-fit";
function subscribeFit(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(mediaFitKey, callback);
  return () => { window.removeEventListener("storage", callback); window.removeEventListener(mediaFitKey, callback); };
}
function getFit() {
  try { return localStorage.getItem(mediaFitKey) === "fit"; } catch { return false; }
}
const categories = [
  ["image", "Gambar", "image"], ["cover", "Sampul", "preview"], ["video", "Video", "video"],
  ["file", "Dokumen", "articles"], ["audio", "Audio", "audio"],
] as const;
const formats = [["Gambar / Sampul", imageFileAccept], ["Video", videoFileAccept], ["Audio", audioFileAccept], ["Dokumen", documentFileAccept]];

function UploadFormats() {
  const id = useId();
  return <span className="group inline-flex">
    <button type="button" aria-label="Ekstensi file yang didukung" aria-describedby={id}
      className="grid size-8 place-items-center rounded-full text-accent hover:bg-paper focus-visible:outline-focus"><Icon name="info" /></button>
    <span id={id} role="tooltip" className="invisible absolute inset-x-4 top-14 z-10 grid grid-cols-2 gap-x-3 gap-y-2 rounded-md border border-rule bg-card px-3 py-2 text-sm shadow-xl group-hover:visible group-focus-within:visible sm:inset-x-7 sm:max-w-md">
      {formats.map(([label, extensions]) => <span className="min-w-0" key={label}>
        <strong className="block">{label}</strong><span className="break-words text-xs text-muted">{extensions.split(",").join(", ")}</span>
      </span>)}
    </span>
  </span>;
}

function readDimensions(url: string, kind: "image" | "video", done: (size: string) => void) {
  const image = kind === "image" ? new window.Image() : undefined;
  const video = kind === "video" ? document.createElement("video") : undefined;
  const release = () => {
    if (image) { image.onload = image.onerror = null; image.removeAttribute("src"); }
    if (video) { video.onloadedmetadata = video.onerror = null; video.removeAttribute("src"); video.load(); }
    clearTimeout(timer);
  };
  function finish(width: number, height: number) {
    release();
    done(width && height ? `${width} × ${height} px` : "");
  }
  const timer = setTimeout(() => finish(0, 0), 8000);
  if (image) {
    image.onload = () => finish(image.naturalWidth, image.naturalHeight);
    image.onerror = () => finish(0, 0);
    image.src = url;
  }
  if (video) {
    video.preload = "metadata";
    video.onloadedmetadata = () => finish(video.videoWidth, video.videoHeight);
    video.onerror = () => finish(0, 0);
    video.src = url;
    video.load();
  }
  return release;
}

function MediaDimensions({ item, uploadedSize }: { item: LibraryItem; uploadedSize?: string }) {
  if (item.width && item.height) return `${item.width} × ${item.height} px`;
  if (uploadedSize) return uploadedSize;
  if (!item.url || (item.kind !== "image" && item.kind !== "video")) return "—";
  return <LegacyDimensions key={item.url} url={item.url} kind={item.kind} />;
}

function LegacyDimensions({ url, kind }: { url: string; kind: "image" | "video" }) {
  const [dimensions, setDimensions] = useState("");
  const element = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!element.current) return;
    let cleanup: (() => void) | undefined;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        observer.disconnect();
        cleanup = readDimensions(url, kind, setDimensions);
      }
    }, { rootMargin: "160px" });
    observer.observe(element.current);
    return () => { observer.disconnect(); cleanup?.(); };
  }, [url, kind]);
  return <span ref={element}>{dimensions || "—"}</span>;
}

type Detail = MediaAsset & { usage: { id: string; title: string }[]; uploaderId?: string | null; uploader?: string | null; createdAt: string };

export function Library({ upload, remove, superAdmin, actorId, initialUpload }:
  { upload: boolean; remove: boolean; superAdmin: boolean; actorId: string; initialUpload: boolean }) {
  const fit = useSyncExternalStore(subscribeFit, getFit, () => false);
  const focusReturn = useRef<HTMLElement | null>(null);
  const [summary, setSummary] = useState<Summary>([]);
  const [detailPlaying, setDetailPlaying] = useState(false);
  const [detailNotice, setDetailNotice] = useState("");
  const [q, setQuery] = useState("");
  const [kind, setKind] = useState("");
  const [orphan, setOrphan] = useState(false);
  const [sort, setSort] = useState("latest");
  const [uploadOpen, setUploadOpen] = useState(initialUpload);
  const [allSelected, setAllSelected] = useState(false);
  const [hidden, setHidden] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const [refresh, reload] = useState(0);
  const [result, setResult] = useState<{ key: string; items: LibraryItem[]; total: number; error?: string }>();
  const [trash, setTrash] = useState(false);
  const [view, setView] = useState<"grid" | "list">("grid");
  const [selected, setSelected] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const removal = useUndoDelete();
  const { confirmDelete, confirmation } = useConfirmDelete();
  const [error, setError] = useState("");
  const [uploadDimensions, setUploadDimensions] = useState<Record<string, string>>({});
  const [progress, setProgress] = useState<number>();
  const [detail, setDetail] = useState<Detail>();
  const [alt, setAlt] = useState("");
  const [filename, setFilename] = useState("");
  const [detailMode, setDetailMode] = useState<"preview" | "edit">("preview");
  const [busy, setBusy] = useState(false);
  const uploading = useRef(false);
  const filter = new URLSearchParams({ q, sort, orphan: String(orphan && !trash), trash: String(trash), page: String(page), limit: "24", total: "true", summary: "true" });
  if (kind) filter.set("kind", kind);
  const query = filter.toString();
  const key = refresh + ":" + query;
  const current = result?.key === key ? result : undefined;
  const items = current?.items.filter(({ id }) => !hidden.includes(id)) ?? [];

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch("/api/admin/media?" + query, { signal: controller.signal });
        if (!response.ok) throw new Error("Daftar media gagal dimuat.");
        const items = await response.json() as LibraryItem[];
        if (!controller.signal.aborted) {
          setResult({ key, items, total: Number(response.headers.get("X-Total-Count") ?? items.length) });
          setSummary(JSON.parse(response.headers.get("X-Media-Totals") ?? "[]") as Summary);
        }
      } catch (error) {
        if (!controller.signal.aborted) setResult({ key, items: [], total: 0, error: (error as Error).message });
      }
    }, 180);
    return () => { controller.abort(); clearTimeout(timer); };
  }, [key, query]);

  async function add(files: File[]) {
    if (!files.length || uploading.current) return;
    uploading.current = true;
    setError("");
    setProgress(0);
    const failed: string[] = [];
    try {
      for (const file of files) {
        setProgress(0);
        const extension = "." + file.name.split(".").at(-1)?.toLowerCase();
        const video = file.type.startsWith("video/") || videoFileAccept.split(",").includes(extension);
        const objectUrl = video ? URL.createObjectURL(file) : undefined;
        let stop: (() => void) | undefined;
        const size = objectUrl ? new Promise<string>((resolve) => { stop = readDimensions(objectUrl, "video", resolve); }) : undefined;
        try {
          const asset = await uploadAsset(file, setProgress);
          if (asset.kind === "video" && size) {
            const dimensions = await size;
            if (dimensions) setUploadDimensions((current) => ({ ...current, [asset.id]: dimensions }));
          }
        }
        catch (reason) { failed.push(file.name + " · " + (reason as Error).message); }
        finally { stop?.(); if (objectUrl) URL.revokeObjectURL(objectUrl); }
      }
      if (failed.length) setError(failed.join(" "));
      else setUploadOpen(false);
      setPage(1);
      reload((value) => value + 1);
    }
    catch (reason) { setError((reason as Error).message); }
    finally { uploading.current = false; setProgress(undefined); }
  }
  async function open(id: string, mode: "preview" | "edit" = "preview") {
    if (locked) return;
    if (!detail && document.activeElement instanceof HTMLElement) focusReturn.current = document.activeElement;
    setBusy(true);
    setError("");
    setDetailNotice("");
    try {
      const result = await request<Detail>("/api/admin/media/" + id);
      setDetail(result);
      setDetailMode(mode);
      setDetailPlaying(false);
      setFilename(result.originalName ?? "");
      setAlt(result.altText ?? "");
    } catch (reason) { setError((reason as Error).message); }
    finally { setBusy(false); }
  }

  async function saveInfo() {
    if (!detail) return;
    setBusy(true);
    setError("");
    try {
      const patch = { altText: alt === (detail.altText ?? "") ? undefined : alt || null,
        originalName: detailMode === "edit" && filename.trim() !== detail.originalName ? filename.trim() : undefined };
      const updated = await request<MediaAsset>("/api/admin/media/" + detail.id, "PATCH", patch);
      setDetail({ ...detail, ...updated });
      setAlt(updated.altText ?? "");
      setDetailNotice("Info media disimpan.");
      setDetailMode("preview");
      reload((value) => value + 1);
    } catch (reason) { setError((reason as Error).message); }
    finally { setBusy(false); }
  }

  async function copy(item: MediaAsset, markdown = false) {
    if (!item.url) return;
    const setNotice = detail ? setDetailNotice : setMessage;
    try {
      await navigator.clipboard.writeText(markdown ? mediaMarkdown(item.kind, item.url, item.originalName ?? "Media", item.altText) : item.url);
      setNotice(markdown ? "Markdown disalin." : "URL disalin.");
    } catch { setNotice("Gagal menyalin. Coba lagi."); }
  }

  async function matchingIds() {
    const ids = new Set<string>();
    const filter = new URLSearchParams({ q, sort, orphan: String(orphan && !trash), trash: String(trash), limit: "100" });
    if (kind) filter.set("kind", kind);
    for (let index = 1; index <= 10_000; index++) {
      filter.set("page", String(index));
      const result = await request<LibraryItem[]>("/api/admin/media?" + filter);
      result.forEach(({ id }) => ids.add(id));
      if (result.length < 100) break;
    }
    return [...ids];
  }

  async function runBatch(ids: string[], action: "trash" | "restore" | "delete", force = false) {
    setBusy(true);
    setMessage("");
    setError("");
    const failed: { id: string; error: string }[] = [];
    let done = 0;
    try {
      for (let index = 0; index < ids.length; index += 100) {
        const chunk = ids.slice(index, index + 100);
        const response = await request<{ failed: typeof failed }>("/api/admin/media", "PATCH", { ids: chunk, action, force });
        failed.push(...response.failed);
        done += chunk.length;
      }
      setMessage(`${done - failed.length} selesai${failed.length ? `, ${failed.length} gagal` : ""}.`);
      if (failed.length) setError(new ApiError(409, failed[0].error).message);
    } catch (error) { setError((error as Error).message); }
    finally {
      setHidden([]);
      setAllSelected(false);
      setSelected([...failed.map(({ id }) => id), ...ids.slice(done)]);
      setPage(1);
      reload((value) => value + 1);
      setBusy(false);
    }
  }

  function queue(ids: string[], permanent = false, confirmed = false, force = false) {
    if (!ids.length || removal.waiting) return;
    if (!confirmed) {
      const label = ids.length === 1 ? (items.find((item) => item.id === ids[0]) ?? detail)?.originalName ?? "media ini" : ids.length + " media";
      confirmDelete({ description: `${permanent ? "Hapus permanen" : "Pindahkan ke Trash"} ${label}?`,
        onConfirm: () => queue(ids, permanent, true, force) });
      return;
    }
    setDetail(undefined);
    const previous = selected;
    const previousAll = allSelected;
    setSelected([]);
    setAllSelected(false);
    setHidden(ids);
    removal.queue(permanent ? "Media akan dihapus permanen." : "Media akan dipindahkan ke Trash.",
      () => void runBatch(ids, permanent ? "delete" : "trash", force), () => {
        setHidden([]);
        setSelected(previous);
        setAllSelected(previousAll);
      });
  }

  async function selectMatching(removeAll = false) {
    setBusy(true);
    setError("");
    try {
      const ids = await matchingIds();
      if (removeAll) queue(ids, trash, true);
      else { setSelected(ids); setAllSelected(ids.length > 0); }
    } catch (error) { setError((error as Error).message); }
    finally { setBusy(false); }
  }

  const locked = busy || removal.waiting;
  const name = (item: LibraryItem) => item.originalName ?? "Media";
  const checkbox = (item: LibraryItem) => remove ? <input type="checkbox" className="size-4 accent-accent" aria-label={"Pilih " + name(item)}
    checked={selected.includes(item.id)} disabled={locked} onChange={(event) => {
      setAllSelected(false);
      setSelected(event.target.checked ? [...selected, item.id] : selected.filter((id) => id !== item.id));
    }} /> : undefined;

  const canEdit = (item: { uploaderId?: string | null }) => !trash && upload && (superAdmin || item.uploaderId === actorId);
  const resetSelection = () => { setSelected([]); setAllSelected(false); };
  const selectAll = <SelectAll label={view === "grid" ? "Pilih Semua" : "Select All"} checked={allSelected} partial={!!selected.length} disabled={locked || (!items.length && !selected.length)}
    onChange={() => allSelected ? resetSelection() : void selectMatching()} />;
  const groups = categories.map(([key, label, icon]) => ({
    key, label, icon, rows: items.filter((item) => (item.kind === "image" && item.isCover ? "cover" : item.kind) === key),
  }));
  const tableGroups = current && !current.error && !q.trim() && !kind && !trash && !orphan
    ? groups : groups.filter(({ rows }) => rows.length);
  function groupControl(ids: string[], label: string) {
    const checked = ids.length > 0 && ids.every((id) => selected.includes(id));
    return <SelectAll label={"Pilih semua " + label} checked={checked} partial={ids.some((id) => selected.includes(id))} disabled={locked || !ids.length}
      onChange={() => {
        setAllSelected(false);
        setSelected((previous) => checked ? previous.filter((id) => !ids.includes(id)) : [...new Set([...previous, ...ids])]);
      }} />;
  }
  const actions = (item: LibraryItem) => <div className="flex gap-0.5">
    <RowAction icon="preview" label={"Pratinjau " + name(item)} disabled={locked} onClick={() => void open(item.id)} />
    <RowAction icon="copy" label={"Salin URL " + name(item)} disabled={!item.url} onClick={() => void copy(item)} />
    <RowAction icon="code" label={"Salin Markdown " + name(item)} disabled={!item.url} onClick={() => void copy(item, true)} />
    <RowAction icon={trash ? "restore" : "trash"} label={(trash ? "Pulihkan " : "Hapus ") + name(item)} disabled={locked || !remove}
      onClick={() => trash ? void runBatch([item.id], "restore") : queue([item.id])} />
  </div>;

  const tabs = [["", "Semua", "folder"], ...categories.filter(([id]) => id !== "cover")] as const;
  const ordered = groups.flatMap((group) => group.rows);
  const currentIndex = detail ? ordered.findIndex((item) => item.id === detail.id) : -1;
  const previous = currentIndex > 0 ? ordered[currentIndex - 1] : undefined;
  const next = currentIndex >= 0 ? ordered[currentIndex + 1] : undefined;

  return <div className="space-y-4">
    <div role="group" aria-label="Jenis media" className="flex flex-wrap gap-2">
      {tabs.map(([id, label, icon]) => {
        const totals = summary.filter((entry) => !id || entry.kind === id);
        const count = totals.reduce((sum, entry) => sum + entry.count, 0);
        const bytes = totals.reduce((sum, entry) => sum + entry.bytes, 0);
        return <Button key={id} variant={kind === id ? "default" : "outline"} aria-pressed={kind === id} disabled={locked}
          onClick={() => { setKind(id); setPage(1); resetSelection(); }}><Icon name={icon} />{label}
          <span className="text-xs opacity-90">{count} · {mediaSize(bytes)}</span></Button>;
      })}
      <Button variant="outline" className="sm:ml-auto" aria-pressed={fit} onClick={() => {
        try { localStorage.setItem(mediaFitKey, fit ? "cover" : "fit"); window.dispatchEvent(new Event(mediaFitKey)); } catch {}
      }}>{fit ? "Fit" : "Cover"}</Button>
    </div>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <label className="min-w-0 flex-1 basis-48"><span className="sr-only">Cari media</span>
        <input type="search" className={field + " mt-0 max-w-sm"} placeholder="Cari media" maxLength={100} value={q} disabled={locked}
          onChange={(event) => { setQuery(event.target.value); setPage(1); resetSelection(); }} />
      </label>
      <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
        <LayoutSwitch value={view} onChange={setView} />
        <DataPopup label="Filter" icon="filter" disabled={locked}>{(close) => {
          function apply(nextKind: string, nextOrphan: boolean) {
            setKind(nextKind);
            setOrphan(nextOrphan);
            setPage(1);
            resetSelection();
            close();
          }
          return <form key={kind + orphan + trash} className="space-y-3" onSubmit={(event) => {
            event.preventDefault();
            const values = new FormData(event.currentTarget);
            apply(String(values.get("kind") ?? ""), values.has("orphan"));
          }}>
            <label className="block">Jenis media<select className={field} name="kind" defaultValue={kind}>
              {([["", "Semua"], ...categories] as const).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select></label>
            {!trash && <label className="flex items-center gap-2"><input type="checkbox" name="orphan" defaultChecked={orphan} /> Tanpa referensi &gt;30 hari</label>}
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => apply("", false)}>Reset</Button><Button type="submit">Terapkan</Button>
            </div>
          </form>;
        }}</DataPopup>
        <SortMenu value={sort} options={mediaSortOptions} disabled={locked} onChange={(value) => {
          setSort(value); setPage(1); resetSelection();
        }} />
        {remove && <Button variant="outline" disabled={locked} onClick={() => {
          setTrash(!trash); setPage(1); resetSelection();
        }}>{trash ? "Pustaka" : "Trash"}</Button>}
        {upload && !trash && <Button disabled={locked || progress !== undefined} onClick={() => { setError(""); setUploadOpen(true); }}>
          <Icon name="plus" />Unggah Media
        </Button>}
      </div>
    </div>
    {error && !detail && !uploadOpen && <p role="alert">{error}</p>}
    <div className="flex flex-wrap items-center gap-2">
      {remove && <>
        {view === "grid" && <GridSelectAll>{selectAll}</GridSelectAll>}
        {trash && <Button variant="outline" disabled={locked || !selected.length} onClick={() => void runBatch(selected, "restore")}>Pulihkan</Button>}
        <DeleteActions count={selected.length} disabled={locked} empty={!current?.total} permanent={trash} total={current?.total} itemLabel="media"
          onSelected={() => queue(selected, trash, true)} onAll={() => void selectMatching(true)} />
      </>}
      {current && !current.error && <ItemsCount count={Math.max(0, current.total - hidden.length)} />}
    </div>
    {message && <p role="status">{message}</p>}
    {confirmation}
    {removal.toast}
    {view === "grid" ? groups.filter(({ rows }) => rows.length).map(({ key, label, icon, rows }) => <section key={key} aria-label={label} className="space-y-3">
      <h2 className="flex items-center gap-2 border-b border-rule pb-2 font-display font-semibold"><Icon name={icon} />{label}<ItemsCount count={rows.length} /></h2>
      <div className="grid gap-3 min-[440px]:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
        {rows.map((item) => <MediaTile key={item.id} item={item} uploadedSize={uploadDimensions[item.id]}
          select={checkbox(item)} actions={actions(item)} fit={fit} open={() => void open(item.id)} />)}
      </div>
    </section>) : tableGroups.map(({ key, label, icon, rows }) => <section key={key} className="space-y-3">
      <h2 className="flex items-center gap-2 font-display font-semibold"><Icon name={icon} />{label}<ItemsCount count={rows.length} /></h2>
      {key === "file" && rows.some((item) => item.mimeType === "application/pdf") && <Script src="/media-page-size.js" defer />}
      <Table>
        <caption className="sr-only">{label}</caption>
        <thead><tr>{remove && <th scope="col" aria-label="Seleksi">{groupControl(rows.map(({ id }) => id), label)}</th>}
          <TableHeading icon="articles">Nama File</TableHeading><TableHeading icon="calendar">Dibuat</TableHeading>
          <TableHeading icon="folder">Tipe</TableHeading><TableHeading icon="archive">Ukuran File</TableHeading>
          <TableHeading icon={key === "file" ? "pdf" : key === "audio" ? "history" : "resize"}>
            {key === "file" ? "Ukuran Halaman" : key === "audio" ? "Durasi Suara" : "Ukuran Pixel"}
          </TableHeading>
          <TableHeading icon="person">Pengunggah</TableHeading><TableHeading icon="options">Actions</TableHeading>
        </tr></thead>
        <tbody>{!rows.length && <tr><td colSpan={remove ? 8 : 7} className="text-muted">Tidak ada media.</td></tr>}
        {rows.map((item) => <tr key={item.id}>
          {remove && <td>{checkbox(item)}</td>}<td><button type="button" className="text-left font-semibold text-accent hover:underline"
            onClick={() => void open(item.id)}>{name(item)}</button></td>
          <td>{dateLabel(item.createdAt)}</td><td><span className="rounded-full border border-rule bg-paper px-2 py-1 text-xs font-semibold">{label}</span></td>
          <td>{(item.sizeBytes / 1000).toFixed(1)} kB</td>
          <td className="whitespace-nowrap">{key === "audio" ? <AudioDuration key={item.url} value={item.durationSec} /> :
            key === "file" ? item.url && item.mimeType === "application/pdf" ? createElement("media-page-size", { key: item.url, "data-url": item.url }, "—") : "—" :
            <MediaDimensions item={item} uploadedSize={uploadDimensions[item.id]} />}</td>
          <td>{item.uploader ?? "—"}</td><td>{actions(item)}</td>
        </tr>)}</tbody>
      </Table>
    </section>)}
    {!current && <p role="status" className="text-muted">Memuat media…</p>}
    {current?.error && <p role="alert">{current.error}</p>}
    {current && !current.error && !items.length && (view === "grid" || !tableGroups.length) && <p className="text-muted">Tidak ada media.</p>}
    <div className="flex gap-2">
      {page > 1 && <Button disabled={locked} variant="outline" onClick={() => setPage(page - 1)}>Sebelumnya</Button>}
      {(current?.total ?? 0) > page * 24 && <Button disabled={locked} variant="outline" onClick={() => setPage(page + 1)}>Berikutnya</Button>}
    </div>
    <Modal open={uploadOpen} onOpenChange={(open) => setUploadOpen(open)} dismissible={progress === undefined}
      title="Unggah Media" titleAside={<UploadFormats />} fitContent description="Pilih file dari perangkat atau seret ke area unggah.">
      <div className="space-y-3 rounded-md border border-dashed border-rule bg-paper p-4"
        onDragOver={(event) => { if (event.dataTransfer.types.includes("Files")) event.preventDefault(); }}
        onDrop={(event) => { event.preventDefault(); void add(Array.from(event.dataTransfer.files)); }}>
        <label className="block">File media<input className={field} type="file" multiple
          accept={[...new Set(formats.flatMap(([, list]) => list.split(",")))].join(",")}
          disabled={progress !== undefined} onChange={(event) => {
            const files = Array.from(event.currentTarget.files ?? []);
            event.currentTarget.value = "";
            void add(files);
          }} /></label>
        {progress !== undefined && <p role="status">{progress === 100 ? "Memproses media…" : "Mengunggah media…"}
          <progress className="mt-1 block w-full" aria-label="Progres unggahan media" value={progress} max={100} /></p>}
        {error && <p role="alert">{error}</p>}
      </div>
    </Modal>
    <Modal open={!!detail} onOpenChange={(open) => { if (!open) setDetail(undefined); }} dismissible={!busy}
      returnFocus={() => focusReturn.current?.focus()}
      onKeyDown={(event) => {
        if ((event.target as HTMLElement).closest("input,textarea,select,video,audio,[role=slider]")) return;
        const target = event.key === "ArrowLeft" ? previous : event.key === "ArrowRight" ? next : undefined;
        if (target) { event.preventDefault(); void open(target.id); }
      }}
      title={detail?.originalName ?? "Detail media"} description={detail ? `${detail.mimeType} · ${detail.status}` : "Detail media"}>
      {detail && <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" aria-label="Media sebelumnya" disabled={busy || !previous} onClick={() => previous && void open(previous.id)}><Icon name="previous" />Sebelumnya</Button>
          <Button variant="outline" aria-label="Media berikutnya" disabled={busy || !next} onClick={() => next && void open(next.id)}>Berikutnya<Icon name="next" /></Button>
        </div>
        {detail.url && (detail.kind === "image" ? <div className="relative aspect-[4/3] max-h-[50dvh] bg-paper">
          <Image src={detail.url} alt={detail.altText ?? ""} fill unoptimized className="object-contain" />
        </div> : detail.kind === "video" ? <video key={detail.url} className="max-h-80 w-full rounded bg-paper"
          src={detail.url} poster={detail.posterUrl} controls playsInline preload="metadata" />
          : detail.kind === "audio" ? <AudioControls key={detail.url} url={detail.url} playing={detailPlaying}
            knownDuration={Number(detail.durationSec)} onPlaying={setDetailPlaying} />
            : <a className="text-accent underline focus-visible:outline-focus" href={detail.url} target="_blank" rel="noopener noreferrer">Buka dokumen</a>)}
        <dl className="grid grid-cols-2 gap-2 rounded-lg border border-rule bg-paper p-3 text-sm sm:grid-cols-3">
          <div><dt className="text-muted">Ukuran</dt><dd>{mediaSize(detail.sizeBytes)}</dd></div>
          <div><dt className="text-muted">Diunggah</dt><dd>{dateLabel(detail.createdAt)}</dd></div>
          <div><dt className="text-muted">Pengunggah</dt><dd>{detail.uploader || "—"}</dd></div>
          {detail.width && detail.height ? <div><dt className="text-muted">Dimensi</dt><dd>{detail.width} × {detail.height} px</dd></div> : null}
          {detail.durationSec && <div><dt className="text-muted">Durasi</dt><dd>{durationLabel(Number(detail.durationSec))}</dd></div>}
        </dl>
        {error && <p role="alert">{error}</p>}
        {detailNotice && <p role="status" className="text-sm">{detailNotice}</p>}
        {canEdit(detail) ? <form className="space-y-2" onSubmit={(event) => { event.preventDefault(); void saveInfo(); }}>
          {detailMode === "edit" && <label className="block">Nama file<input className={field} value={filename} required maxLength={255}
            onChange={(event) => setFilename(event.target.value)} /></label>}
          <label className="block">Alt Text / Keterangan<input className={field} value={alt} maxLength={250}
            onChange={(event) => setAlt(event.target.value)} /></label>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={busy}>Simpan info</Button>
            {detailMode !== "edit" && <Button variant="ghost" onClick={() => setDetailMode("edit")}>Ubah nama file</Button>}
          </div>
        </form> : detail.altText && <p className="text-sm text-muted">{detail.altText}</p>}
        {detail.url && <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => void copy(detail)}><Icon name="copy" />Salin URL</Button>
          <Button variant="outline" onClick={() => void copy(detail, true)}><Icon name="code" />Salin Markdown</Button>
          <Button asChild variant="outline"><a href={detail.url} download={detail.originalName ?? "media"}><Icon name="download" />Unduh</a></Button>
        </div>}
        <section><h3 className="font-bold">Dipakai oleh</h3>
          {detail.usage.length ? <ul className="space-y-1">{detail.usage.map((post) =>
            <li key={post.id}><Link className="text-accent hover:underline" href={`/admin/posts/${post.id}`}>{post.title}</Link></li>)}</ul>
            : <p className="text-sm text-muted">Tidak ada artikel yang bisa Anda lihat.</p>}
        </section>
        {trash && remove && superAdmin && <Button disabled={locked} variant="outline" onClick={() => queue([detail.id], true, false, true)}>Hapus dan lepaskan referensi</Button>}
      </div>}
    </Modal>
  </div>;
}
