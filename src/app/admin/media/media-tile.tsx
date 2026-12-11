"use client";

/* eslint-disable @next/next/no-img-element -- Intrinsic media dimensions are read from the loaded image. */
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/icon";
import { dateLabel } from "../client";
import { coverActionsClass } from "../data-controls";
import { AudioArtwork, AudioControls, durationLabel } from "./audio-card";
import type { MediaAsset } from "./upload";

export type LibraryItem = MediaAsset & {
  isCover: boolean; uploaderId: string | null; uploader: string | null; createdAt: string; deletedAt: string | null;
};

export function mediaSize(bytes: number) {
  const unit = bytes >= 1e9 ? "GB" : bytes >= 1e6 ? "MB" : bytes >= 1e3 ? "kB" : "B";
  const scale = unit === "GB" ? 1e9 : unit === "MB" ? 1e6 : unit === "kB" ? 1e3 : 1;
  return new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 }).format(bytes / scale) + " " + unit;
}

const documentColors = {
  pdf: "text-[var(--color-danger)]", doc: "text-accent", docx: "text-accent",
  xls: "text-[var(--color-success)]", xlsx: "text-[var(--color-success)]",
  zip: "text-[var(--color-warning)]",
} as const;

function VideoTile({ item }: { item: LibraryItem }) {
  const container = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [metadata, setMetadata] = useState({ duration: Number(item.durationSec), width: item.width, height: item.height });
  useEffect(() => {
    if (!container.current) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { setVisible(true); observer.disconnect(); }
    }, { rootMargin: "160px" });
    observer.observe(container.current);
    return () => observer.disconnect();
  }, []);
  return <div ref={container} className="relative aspect-[4/3] bg-paper">
    {visible && item.url ? <video src={item.url} poster={item.posterUrl} muted playsInline preload="metadata" aria-hidden="true"
      className="size-full object-cover" onLoadedMetadata={(event) => {
        const { duration, videoWidth, videoHeight } = event.currentTarget;
        setMetadata({ duration, width: videoWidth, height: videoHeight });
      }} /> : item.posterUrl && <img src={item.posterUrl} alt="" loading="lazy" decoding="async" className="size-full object-cover" />}
    <span className="absolute inset-0 grid place-items-center" aria-hidden="true">
      <span className="grid size-11 place-items-center rounded-full border border-rule bg-card text-accent"><Icon name="play" /></span>
    </span>
    <span className="absolute bottom-2 left-2 rounded-md bg-card px-2 py-1 text-xs text-ink">
      {durationLabel(metadata.duration)}{metadata.width && metadata.height ? ` · ${metadata.width} × ${metadata.height} px` : ""}
    </span>
  </div>;
}

export function MediaTile({ item, select, actions, open, uploadedSize, fit }: {
  uploadedSize?: string; item: LibraryItem; select?: React.ReactNode; actions: React.ReactNode; open: () => void; fit: boolean;
}) {
  const [playing, setPlaying] = useState(false);
  const [intrinsic, setIntrinsic] = useState("");
  const name = item.originalName ?? "Media";
  const extension = (item.originalName?.match(/\.([a-z0-9]+)$/i)?.[1] ?? item.url?.split(".").at(-1) ?? "").toLowerCase();
  const dimensions = item.width && item.height ? `${item.width} × ${item.height} px` : uploadedSize || intrinsic;
  const documentTone = documentColors[extension as keyof typeof documentColors] ?? "text-muted";

  return <article className="group relative min-w-0 overflow-hidden rounded-card border border-rule bg-card hover:border-accent">
    {select && <div className="absolute left-2 top-2 z-10 rounded bg-card p-1">{select}</div>}
    <div className={coverActionsClass + " flex max-w-[calc(100%-3rem)] flex-wrap justify-end"}>{actions}</div>
    <button type="button" onClick={open} className="block w-full text-left focus-visible:outline-focus">
      {item.kind === "video" ? <VideoTile key={item.url} item={item} /> : <div className="relative aspect-[4/3] bg-paper">
        {item.kind === "image" && item.url ? <img src={item.url} alt={item.altText ?? ""} className={"size-full " + (fit ? "object-contain" : "object-cover")}
          loading="lazy" decoding="async" onLoad={(event) => {
            if (item.width && item.height) return;
            const { naturalWidth, naturalHeight } = event.currentTarget;
            if (naturalWidth && naturalHeight) setIntrinsic(`${naturalWidth} × ${naturalHeight} px`);
          }} /> : item.kind === "audio" ? <AudioArtwork playing={playing} /> :
            <span className={"grid size-full place-items-center " + documentTone}><Icon name={extension === "pdf" ? "pdf" : "articles"} /></span>}
        {item.status !== "ready" && <span className="absolute bottom-2 right-2 rounded bg-card px-2 py-1 text-xs">{item.status}</span>}
        {item.kind === "image" && dimensions && <span className="absolute bottom-2 left-2 rounded bg-card px-2 py-1 text-xs">{dimensions}</span>}
      </div>}
      <div className="space-y-1 p-3">
        <strong className="block break-words text-sm">{name}</strong>
        <p className="text-xs text-muted">{dateLabel(item.createdAt)}</p>
        <p className="text-xs text-muted">{mediaSize(item.sizeBytes)}{extension && <span className="ml-2 rounded border border-rule px-1 uppercase">{extension}</span>}</p>
      </div>
    </button>
    {item.kind === "file" && item.url && <div className="flex flex-wrap gap-3 px-3 pb-3 text-xs text-accent">
      <a className="underline focus-visible:outline-focus" href={item.url} target="_blank" rel="noopener noreferrer">Buka</a>
      <a className="underline focus-visible:outline-focus" href={item.url} download={name}>Unduh</a>
    </div>}
    {item.kind === "audio" && item.url && <AudioControls key={item.url} url={item.url} playing={playing}
      knownDuration={Number(item.durationSec)} onPlaying={setPlaying} />}
  </article>;
}
