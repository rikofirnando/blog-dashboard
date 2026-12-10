"use client";
import dynamic from "next/dynamic";
import { sketchFitsDocument, sketchHeight, sketchWidth } from "@/lib/sketch-input";
import Image from "next/image";
import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import { createContext, createElement, useContext, useEffect, useRef, useState, type FormEvent, type PointerEvent } from "react";
import { Modal } from "@/components/ui/dialog";
import { normalizeEmbed } from "@/lib/embeds";
import { pdfLayout, pdfSource } from "@/lib/pdf-input";
import { audioSource, directVideoSource, legacyVideoSizes, videoSource, videoWidth } from "@/lib/media-url";
import { ToolbarControl, ToolbarPicker } from "./toolbar-controls";
import { ToolbarIcon } from "./toolbar-icons";
import { field, request } from "../../client";
import { MediaPicker } from "../../media/media-picker";
import type { MediaAsset } from "../../media/upload";

export const ImageEditing = createContext(false);

const PaintDialog = dynamic(() => import("./paint").then((module) => module.PaintDialog));

function useAsset(id?: string) {
  const [entry, setEntry] = useState<MediaAsset>();
  useEffect(() => {
    if (!id) return;
    let active = true;
    request<MediaAsset>("/api/admin/media/" + id).then((value) => {
      if (active) setEntry(value);
    }, () => {});
    return () => { active = false; };
  }, [id]);
  return id === entry?.id ? entry : undefined;
}

export function ImageView({ node, updateAttributes, editor, selected }: NodeViewProps) {
  const { mediaId, alt, decorative, caption, width, align, src, sketchData } = node.attrs;
  const asset = useAsset(mediaId);
  const [painting, setPainting] = useState(false);
  const [drag, setDrag] = useState<number>();
  const container = useRef<HTMLDivElement>(null);
  const start = useRef<{ origin: number; width: number; canvas: number; scale: number }>(null);
  const editable = useContext(ImageEditing);
  const currentWidth = drag ?? (Number(width) || 100);
  const clampWidth = (value: number) => Math.min(100, Math.max(10, Math.round(value)));

  function measure(event: PointerEvent<HTMLButtonElement>) {
    const initial = start.current;
    if (!initial) return currentWidth;
    return clampWidth(initial.width + (event.clientX - initial.origin) / initial.canvas * 100 * initial.scale);
  }

  function release() {
    start.current = null;
    setDrag(undefined);
  }

  function resizeStart(event: PointerEvent<HTMLButtonElement>) {
    if (event.button !== 0 || start.current) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    start.current = {
      origin: event.clientX, width: currentWidth, canvas: Math.max(container.current?.clientWidth ?? 0, 1),
      scale: (align === "center" ? 2 : 1) * (event.currentTarget.dataset.side === "left" ? -1 : 1),
    };
  }

  function resizeMove(event: PointerEvent<HTMLButtonElement>) {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) setDrag(measure(event));
  }

  function resizeEnd(event: PointerEvent<HTMLButtonElement>) {
    if (!event.currentTarget.hasPointerCapture(event.pointerId) || !start.current) return;
    const next = measure(event);
    if (next !== start.current.width) updateAttributes({ width: next, wide: false });
    release();
  }

  return <NodeViewWrapper contentEditable={false} className="my-4">
    <div ref={container}>
      <div data-image-node data-sketch-data={sketchData ? JSON.stringify(sketchData) : undefined} style={{ width: currentWidth + "%", marginInline: align === "center" ? "auto" : undefined, marginLeft: align === "right" ? "auto" : undefined }}>
        <div data-selected={selected || drag !== undefined || undefined} className="article-image-node relative rounded"
          onDoubleClick={editable && sketchData ? () => setPainting(true) : undefined}>
          {(asset?.url || (sketchData && src)) ? <Image src={asset?.url || src} alt={decorative ? "" : alt ?? ""} width={asset?.width || (sketchData ? sketchData.canvasWidth ?? sketchWidth : 640)} height={asset?.height || (sketchData ? sketchData.canvasHeight ?? sketchHeight : 360)}
            unoptimized className="h-auto w-full rounded" /> : <p className="rounded bg-paper p-3 text-sm text-muted">Gambar sedang dimuat.</p>}
          {editable && sketchData && <button type="button" className="sketch-edit absolute right-2 top-2 rounded border border-rule bg-card px-2 py-1 text-sm font-semibold text-accent focus-visible:outline-focus"
            onClick={() => setPainting(true)}>Edit Coretan</button>}
          {editable && (asset?.url || sketchData) && (["left", "right"] as const).map((side) => <button key={side} type="button" data-side={side}
            aria-label={"Ubah ukuran gambar dari " + (side === "left" ? "kiri" : "kanan")}
            className={`article-image-resize absolute bottom-0 size-6 touch-none rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus ${side === "left" ? "left-0 cursor-nesw-resize" : "right-0 cursor-nwse-resize"}`}
            onPointerDown={resizeStart} onPointerMove={resizeMove} onPointerUp={resizeEnd}
            onLostPointerCapture={release}
            onKeyDown={(event) => {
              if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return;
              event.preventDefault();
              event.stopPropagation();
              updateAttributes({ width: clampWidth(currentWidth + (event.key === "ArrowRight" ? 5 : -5)), wide: false });
            }}><span aria-hidden="true" className={`pointer-events-none absolute bottom-0 block size-3 border-b-2 border-accent ${side === "left" ? "left-0 border-l-2" : "right-0 border-r-2"}`}>
              <span className={`absolute -bottom-0.5 size-1 bg-[var(--color-danger)] ${side === "left" ? "-left-0.5" : "-right-0.5"}`} />
            </span></button>)}
        </div>
        {caption && <p className="mt-1 text-sm text-muted">{caption}</p>}
      </div>
    </div>
    {painting && <PaintDialog initial={sketchData} initialAlt={alt} close={() => setPainting(false)}
      save={(data, png, nextAlt) => {
        const attrs = { ...node.attrs, sketchData: data, src: png, alt: nextAlt,
          pixelWidth: data.canvasWidth ?? sketchWidth, pixelHeight: data.canvasHeight ?? sketchHeight };
        if (!sketchFitsDocument(editor.getJSON(), attrs, node.attrs)) return false;
        updateAttributes(attrs);
        return true;
      }} />}
  </NodeViewWrapper>;
}

const videoSizeOptions = [
  { value: "50", label: "Kecil 50%" }, { value: "75", label: "Sedang 75%" }, { value: "100", label: "Penuh 100%" },
];
const videoAlignOptions = [
  ["left", "Rata Kiri", "alignLeft"], ["center", "Rata Tengah", "alignCenter"], ["right", "Rata Kanan", "alignRight"],
] as const;

export function VideoView({ node, editor, selected, getPos, updateAttributes, deleteNode }: NodeViewProps) {
  const { mediaId, posterId, src, ratio, size, width, align, caption } = node.attrs;
  const asset = useAsset(mediaId);
  const poster = useAsset(posterId);
  const [pickVideo, setPickVideo] = useState(false);
  const [editCaption, setEditCaption] = useState(false);
  const [pickPoster, setPickPoster] = useState(false);
  const [editUrl, setEditUrl] = useState(false);
  const [urlError, setUrlError] = useState("");
  const [dragWidth, setDragWidth] = useState<number>();
  const container = useRef<HTMLDivElement>(null);
  const dragStart = useRef<{ x: number; width: number; canvas: number; scale: number }>(null);
  const embed = node.type.name === "onlineEmbed";
  const iframe = embed && src ? normalizeEmbed(src) : undefined;
  const video = embed ? directVideoSource(src) : asset?.url;
  const currentWidth = videoWidth(width) ?? legacyVideoSizes[size as keyof typeof legacyVideoSizes] ?? 100;
  const alignment = align ?? "left";

  function resize(event: PointerEvent<HTMLButtonElement>) {
    const start = dragStart.current;
    if (!start) return currentWidth;
    return Math.max(10, Math.min(100, Math.round(start.width + (event.clientX - start.x) * 100 * start.scale / start.canvas)));
  }

  function resizeStart(event: PointerEvent<HTMLButtonElement>) {
    if (event.button !== 0 || dragStart.current) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragStart.current = {
      x: event.clientX, width: currentWidth, canvas: Math.max(container.current?.clientWidth ?? 0, 1),
      scale: (alignment === "center" ? 2 : 1) * (event.currentTarget.dataset.side === "left" ? -1 : 1),
    };
  }

  function resizeMove(event: PointerEvent<HTMLButtonElement>) {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) setDragWidth(resize(event));
  }

  function resizeCancel() { dragStart.current = null; setDragWidth(undefined); }

  function resizeEnd(event: PointerEvent<HTMLButtonElement>) {
    if (dragStart.current && event.currentTarget.hasPointerCapture(event.pointerId)) updateAttributes({ width: resize(event) });
    resizeCancel();
  }

  function replaceVideo(id: string) {
    if (!embed) { updateAttributes({ mediaId: id, posterId: null }); return; }
    const pos = getPos();
    if (typeof pos === "number") editor.commands.insertContentAt({ from: pos, to: pos + node.nodeSize }, {
      type: "localVideo", attrs: { mediaId: id, width: currentWidth, align: alignment, caption },
    });
  }

  function changeUrl(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const source = videoSource(String(new FormData(event.currentTarget).get("src") ?? "").trim());
    if (!source) { setUrlError("Masukkan URL HTTPS YouTube, Vimeo, MP4, WebM, atau OGV yang valid."); return; }
    if (embed) updateAttributes({ src: source });
    else {
      const pos = getPos();
      if (typeof pos !== "number") return;
      if (!editor.commands.insertContentAt({ from: pos, to: pos + node.nodeSize }, {
        type: "onlineEmbed", attrs: { src: source, width: currentWidth, align: alignment, caption },
      })) return;
    }
    setEditUrl(false);
  }

  return <NodeViewWrapper contentEditable={false} className="article-video-node relative my-4" data-selected={selected || undefined}>
    <div ref={container} className="w-full">
      <div className="relative" style={{
        width: (dragWidth ?? currentWidth) + "%",
        marginInline: alignment === "center" ? "auto" : undefined,
        marginLeft: alignment === "right" ? "auto" : undefined,
      }}>
        <div className="article-video-frame relative rounded-lg">
        {iframe ? <iframe src={iframe} style={{ aspectRatio: ratio ?? "16/9" }} className="block w-full rounded-lg bg-paper"
          loading="lazy" title="Video embed" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
          : video ? <div key={video} className="article-video-player" data-video-player>
            <video src={video} poster={poster?.url ?? asset?.posterUrl} preload="metadata" controls playsInline className="block w-full rounded-lg bg-paper" />
          </div>
            : <p className="rounded-lg bg-paper p-3 text-sm text-muted">Video sedang dimuat.</p>}
        {editor.isEditable && (["left", "right"] as const).map((side) => <button key={side} type="button" data-side={side}
          aria-label={"Ubah ukuran video dari " + (side === "left" ? "kiri" : "kanan")}
          className={`article-video-control absolute -bottom-2 z-10 size-6 touch-none rounded-sm focus-visible:outline-focus ${side === "left" ? "-left-1 cursor-nesw-resize" : "-right-1 cursor-nwse-resize"}`}
          onPointerDown={resizeStart} onPointerMove={resizeMove} onPointerUp={resizeEnd} onLostPointerCapture={resizeCancel}
          onKeyDown={(event) => {
            if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
            event.preventDefault();
            updateAttributes({ width: Math.max(10, Math.min(100, currentWidth + (event.key === "ArrowRight" ? 5 : -5))) });
          }}><span aria-hidden="true" className={`pointer-events-none absolute bottom-2 block size-3 border-b-2 border-accent ${side === "left" ? "left-1 border-l-2" : "right-1 border-r-2"}`}>
            <span className={`absolute -bottom-0.5 size-1 bg-[var(--color-danger)] ${side === "left" ? "-left-0.5" : "-right-0.5"}`} />
          </span></button>)}
        </div>
        {caption && <p className="article-video-caption">{caption}</p>}
        {editor.isEditable && <div role="group" aria-label="Kontrol video"
          className="article-video-control absolute right-0 top-0 z-20 flex w-max max-w-full gap-0.5 overflow-x-auto rounded-lg border border-rule bg-card p-0.5 shadow-md">
        <ToolbarPicker label="Ukuran video" value={String(currentWidth)} options={videoSizeOptions}
          change={(value) => updateAttributes({ width: Number(value) })} text>
          <span className="tabular-nums">{dragWidth ?? currentWidth}%</span>
        </ToolbarPicker>
        {videoAlignOptions.map(([value, label, icon]) => <ToolbarControl key={value}
          label={label} shortcut="" active={alignment === value} aria-pressed={alignment === value}
          onClick={() => updateAttributes({ align: value })}><ToolbarIcon name={icon} /></ToolbarControl>)}
        {!embed && <>
          <ToolbarControl label="Pilih poster" onClick={() => setPickPoster(true)}><ToolbarIcon name="image" /></ToolbarControl>
          {posterId && <ToolbarControl label="Gunakan poster otomatis" onClick={() => updateAttributes({ posterId: null })}>
            <ToolbarIcon name="restore" />
          </ToolbarControl>}
        </>}
        <ToolbarControl label="Ganti video" onClick={() => setPickVideo(true)}><ToolbarIcon name="video" /></ToolbarControl>
        <ToolbarControl label="Caption video" onClick={() => setEditCaption(true)}><ToolbarIcon name="edit" /></ToolbarControl>
        <ToolbarControl label="Edit URL video" onClick={() => { setUrlError(""); setEditUrl(true); }}><ToolbarIcon name="edit" /></ToolbarControl>
        <ToolbarControl label="Hapus video" onClick={deleteNode}><ToolbarIcon name="trash" /></ToolbarControl>
        </div>}
      </div>
    </div>
    {pickVideo && <MediaPicker open onOpenChange={setPickVideo} kind="video" onSelect={(item) => replaceVideo(item.id)} />}
    {editCaption && <Modal title="Caption video" description="Teks yang ditampilkan di bawah video." open onOpenChange={setEditCaption}>
      <form className="space-y-3" onSubmit={(event) => {
        event.preventDefault();
        updateAttributes({ caption: String(new FormData(event.currentTarget).get("caption") ?? "") });
        setEditCaption(false);
      }}>
        <label className="block">Caption<input name="caption" className={field} defaultValue={caption ?? ""} maxLength={1000} /></label>
        <ToolbarControl label="Simpan caption" type="submit" variant="default" text>Simpan caption</ToolbarControl>
      </form>
    </Modal>}
    {pickPoster && <MediaPicker open onOpenChange={setPickPoster} kind="image" onSelect={(item) => updateAttributes({ posterId: item.id })} />}
    {editUrl && <Modal title="Edit URL video" description="Gunakan URL YouTube, Vimeo, atau file MP4, WebM, dan OGV."
      open onOpenChange={setEditUrl}>
      <form onSubmit={changeUrl} className="space-y-3">
        <label className="block">URL video<input name="src" className={field} type="url" defaultValue={embed ? src ?? "" : ""} required maxLength={2048} /></label>
        {urlError && <p role="alert" className="text-[var(--color-danger)]">{urlError}</p>}
        <ToolbarControl label="Simpan URL video" variant="default" type="submit" text>Simpan URL video</ToolbarControl>
      </form>
    </Modal>}
  </NodeViewWrapper>;
}

export function AudioView({ node, editor, deleteNode }: NodeViewProps) {
  const { mediaId, src } = node.attrs;
  const asset = useAsset(mediaId);
  const source = mediaId ? asset?.url : audioSource(src);
  return <NodeViewWrapper contentEditable={false} className="my-3 flex items-start gap-1">
    <div className="min-w-0 flex-1">
      {source ? createElement("article-audio", { key: source }, <audio src={source} controls preload="metadata" />)
        : <p className="text-sm text-muted">Audio sedang dimuat.</p>}
    </div>
    {editor.isEditable && <ToolbarControl label="Hapus audio" onClick={deleteNode}><ToolbarIcon name="trash" /></ToolbarControl>}
  </NodeViewWrapper>;
}

const pdfSizes = [{ value: "small", label: "Kecil" }, { value: "medium", label: "Sedang" }, { value: "large", label: "Besar" }];
const pdfAlignments = [{ value: "left", label: "Rata kiri" }, { value: "center", label: "Rata tengah" }, { value: "right", label: "Rata kanan" }];

export function PdfView({ node, editor, selected, updateAttributes, deleteNode }: NodeViewProps) {
  const { mediaId, src } = node.attrs;
  const { size, align, zoom } = pdfLayout(node.attrs);
  const asset = useAsset(mediaId);
  const source = pdfSource(mediaId ? asset?.url : src);
  return <NodeViewWrapper contentEditable={false} className="article-pdf-node" data-selected={selected || undefined} data-pdf-size={size} data-pdf-align={align}>
    {editor.isEditable && <div className="article-pdf-settings" role="group" aria-label="Pengaturan PDF">
      <ToolbarPicker label="Ukuran PDF" value={size} options={pdfSizes} text change={(value) => updateAttributes({ size: value })}>{pdfSizes.find((item) => item.value === size)?.label}</ToolbarPicker>
      <ToolbarPicker label="Perataan PDF" value={align} options={pdfAlignments} text change={(value) => updateAttributes({ align: value })}>{pdfAlignments.find((item) => item.value === align)?.label}</ToolbarPicker>
      <ToolbarControl label="Perkecil PDF" disabled={zoom <= 50} onClick={() => updateAttributes({ zoom: Math.max(50, zoom - 25) })}>−</ToolbarControl>
      <output className="px-1 text-xs tabular-nums">{zoom}%</output>
      <ToolbarControl label="Perbesar PDF" disabled={zoom >= 200} onClick={() => updateAttributes({ zoom: Math.min(200, zoom + 25) })}>+</ToolbarControl>
      <ToolbarControl label="Hapus PDF" onClick={deleteNode}><ToolbarIcon name="trash" /></ToolbarControl>
    </div>}
    {source ? createElement("article-pdf", {
      key: source, "data-pdf-size": size, "data-pdf-align": align, "data-pdf-zoom": zoom, "data-editing": "",
    }, <a href={source} target="_blank" rel="noopener noreferrer">PDF</a>) : <p className="text-sm text-muted">Memuat dokumen PDF…</p>}
  </NodeViewWrapper>;
}
