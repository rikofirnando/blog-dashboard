"use client";

import { SingleSelect } from "@/components/ui/single-select";
import * as Dialog from "@radix-ui/react-dialog";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Button } from "@/components/ui/button";
import { Icon, type IconName } from "@/components/ui/icon";
import {
  flowSymbols, networkSymbols, sketchBackgrounds, sketchImage, sketchInput, sketchLines, sketchMax, sketchMin,
  sketchPng, sketchShapes, sketchSizes, type Sketch,
} from "@/lib/sketch-input";
import { field } from "../../client";
import { heightOf, hitStroke, pencilTools, renderSketch, widthOf, type Point, type Stroke } from "./sketch-canvas";

type Tool = Stroke["tool"] | "select" | "fill";
const basic = {
  select: ["Pilih / Pindah", "resize"], pen: ["Kuas bebas", "brush"], highlighter: ["Stabilo", "highlight"],
  eraser: ["Penghapus", "clear"], fill: ["Isi warna", "textColor"], text: ["Teks", "fontManage"],
} as const satisfies Partial<Record<Tool, readonly [string, IconName]>>;
const symbols = {
  rectangle: ["Kotak", "□"], rounded: ["Persegi panjang membulat", "▢"], ellipse: ["Lingkaran / Elips", "○"],
  parallelogram: ["Jajar genjang", "▱"], diamond: ["Belah ketupat", "◇"], triangle: ["Segitiga", "△"],
  hexagon: ["Segi enam", "⬡"], cylinder: ["Silinder", "⛁"], cloud: ["Awan", "☁"], star: ["Bintang", "☆"],
  callout: ["Balon callout", "☏"], line: ["Garis lurus", "─"], dashed: ["Garis putus-putus", "┄"],
  arrow: ["Panah satu arah", "→"], doubleArrow: ["Panah dua arah", "↔"], orthogonal: ["Konektor siku", "⌝"],
  router: ["Router", "◉"], switch: ["Switch", "⊟"], firewall: ["Firewall", "▤"], server: ["Server", "▥"],
  internet: ["Cloud / Internet", "☁"], laptop: ["Laptop / PC", "▣"], phone: ["Smartphone", "▯"],
  accessPoint: ["Access Point", "⌁"], database: ["Database", "⛁"], terminator: ["Start / End", "⬭"],
  process: ["Process", "□"], decision: ["Decision", "◇"], inputOutput: ["Input / Output", "▱"],
  document: ["Document", "♧"], subprocess: ["Subprocess", "▣"],
} as const;
const backgrounds = { white: "Putih", transparent: "Transparan", grid: "Grid" };
const colors = ["#0f172a", "#0369a1", "#b91c1c", "#15803d", "#b45309", "#7e22ce", "#ffffff"];
const empty: Sketch = { background: "white", canvasWidth: 800, canvasHeight: 450, strokes: [] };
const clampSize = (value: number) => Math.round(Math.min(sketchMax, Math.max(sketchMin, value)));
const maxImageBytes = 5 * 1024 * 1024;

export function PaintDialog({ initial = empty, initialAlt = "", save, close }: {
  initial?: Sketch; initialAlt?: string; save: (state: Sketch, png: string, alt: string) => boolean; close: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const draft = useRef<Stroke>(null);
  const move = useRef<{ index: number; start: Point; original: Stroke }>(null);
  const resize = useRef<{ start: Point; size: Point; axis: string; scale: number }>(null);
  const images = useRef(new Map<string, HTMLImageElement>());
  const frame = useRef(0);
  const gallery = useRef<HTMLDetailsElement>(null);
  const [history, setHistory] = useState({ past: [] as Sketch[], value: initial, future: [] as Sketch[] });
  const [tool, setTool] = useState<Tool>("pen");
  const [color, setColor] = useState(colors[0]);
  const [width, setWidth] = useState(4);
  const [text, setText] = useState("");
  const [font, setFont] = useState<NonNullable<Stroke["font"]>>("sans-serif");
  const [fontSize, setFontSize] = useState(24);
  const [bold, setBold] = useState(false);
  const [italic, setItalic] = useState(false);
  const [cursor, setCursor] = useState<Point>([widthOf(initial) / 2, heightOf(initial) / 2]);
  const [alt, setAlt] = useState(initialAlt);
  const [expanded, setExpanded] = useState(false);
  const [error, setError] = useState("");
  const [imageBusy, setImageBusy] = useState(false);
  const [zoom, setZoom] = useState(100);
  const [dragSize, setDragSize] = useState<Point>();
  const value = history.value;
  const canvasWidth = widthOf(value);
  const canvasHeight = heightOf(value);

  useEffect(() => {
    const store = images.current;
    const target = canvas.current;
    if (!target) return;
    let active = true;
    function draw() { if (active && target) renderSketch(target, value, store); }
    for (const stroke of value.strokes) {
      if (!stroke.image) continue;
      const image = store.get(stroke.image) ?? new Image();
      if (!image.src) {
        image.src = stroke.image;
        store.set(stroke.image, image);
      }
      if (!image.complete) void image.decode().then(draw, () => {});
    }
    draw();
    return () => { active = false; cancelAnimationFrame(frame.current); };
  }, [value]);

  function commit(next: Sketch) {
    if (!sketchInput.safeParse(next).success) {
      setError("Kanvas mencapai batas penyimpanan. Urungkan atau bersihkan beberapa objek.");
      if (canvas.current) renderSketch(canvas.current, value, images.current);
      return;
    }
    setError("");
    setHistory((current) => ({ past: [...current.past.slice(-29), current.value], value: next, future: [] }));
  }

  function undo() {
    setHistory(({ past, value, future }) => !past.length ? { past, value, future } :
      { past: past.slice(0, -1), value: past.at(-1)!, future: [value, ...future] });
  }

  function redo() {
    setHistory(({ past, value, future }) => !future.length ? { past, value, future } :
      { past: [...past, value], value: future[0], future: future.slice(1) });
  }

  function size(w: number, h: number) {
    if (Number.isFinite(w) && Number.isFinite(h) && (w !== canvasWidth || h !== canvasHeight)) {
      commit({ ...value, canvasWidth: clampSize(w), canvasHeight: clampSize(h) });
    }
  }

  function stroke(point: Point, phase: "start" | "move" | "end") {
    const target = canvas.current;
    if (!target) return;
    if (phase === "start") {
      if (draft.current || (tool === "text" && !text.trim()) || tool === "image") return;
      if (tool === "select" || tool === "fill") {
        const ctx = target.getContext("2d");
        if (!ctx) return;
        const index = value.strokes.findLastIndex((object) => hitStroke(ctx, object, point, tool === "fill"));
        if (tool === "fill") {
          if (index < 0) commit({ ...value, backgroundColor: color, background: value.background === "transparent" ? "white" : value.background });
          else commit({ ...value, strokes: value.strokes.with(index, { ...value.strokes[index], fill: color }) });
          return;
        }
        if (index < 0) return;
        const original = value.strokes[index];
        move.current = { index, start: point, original };
        draft.current = original;
      } else {
        draft.current = { tool, width, color, points: [point], ...(tool === "text" && { text: text.trim(), font, fontSize, bold, italic }) };
      }
    } else {
      const pending = draft.current;
      if (!pending) return;
      const dragging = move.current;
      if (dragging) {
        const dx = point[0] - dragging.start[0];
        const dy = point[1] - dragging.start[1];
        draft.current = { ...dragging.original, points: dragging.original.points.map(([x, y]) => [x + dx, y + dy]) };
      } else if (pencilTools.has(pending.tool)) {
        if (pending.points.length < 2000) pending.points.push(point);
      } else if (pending.tool !== "text") pending.points[1] = point;
      if (phase === "end") {
        const final = draft.current ?? pending;
        draft.current = move.current = null;
        cancelAnimationFrame(frame.current);
        const strokes = dragging ? value.strokes.with(dragging.index, final) : [...value.strokes, final];
        commit({ ...value, strokes });
        return;
      }
    }
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => renderSketch(target, value, images.current, draft.current ?? undefined, move.current?.index));
  }

  function draw(event: PointerEvent<HTMLCanvasElement>, phase: "start" | "move" | "end") {
    const target = event.currentTarget;
    if (phase === "start") {
      if (event.button !== 0 || draft.current) return;
      target.setPointerCapture(event.pointerId);
    } else if (!target.hasPointerCapture(event.pointerId)) return;
    const box = target.getBoundingClientRect();
    stroke([
      Math.round(Math.max(0, Math.min(canvasWidth, (event.clientX - box.left) / box.width * canvasWidth))),
      Math.round(Math.max(0, Math.min(canvasHeight, (event.clientY - box.top) / box.height * canvasHeight))),
    ], phase);
  }

  function resizeCanvas(event: PointerEvent<HTMLButtonElement>, axis: string, phase: "start" | "move" | "end") {
    if (phase === "start") {
      if (event.button !== 0) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      resize.current = { start: [event.clientX, event.clientY], size: [canvasWidth, canvasHeight], axis, scale: zoom / 100 };
      return;
    }
    const drag = resize.current;
    if (!drag || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const next: Point = [
      drag.axis === "height" ? drag.size[0] : clampSize(drag.size[0] + (event.clientX - drag.start[0]) / drag.scale),
      drag.axis === "width" ? drag.size[1] : clampSize(drag.size[1] + (event.clientY - drag.start[1]) / drag.scale),
    ];
    if (phase === "move") setDragSize(next);
    else { resize.current = null; setDragSize(undefined); size(...next); }
  }

  function insertSymbol(symbol: Stroke["tool"]) {
    const x = Math.max(0, Math.min(cursor[0] - 42, canvasWidth - 84));
    const y = Math.max(0, Math.min(cursor[1] - 26, canvasHeight - 52));
    commit({ ...value, strokes: [...value.strokes, { tool: symbol, color, width, points: [[x, y], [x + 84, y + 52]] }] });
    setTool("select");
    if (gallery.current) gallery.current.open = false;
  }

  async function addImage(source: File | string) {
    setImageBusy(true);
    setError("");
    try {
      let blob;
      if (typeof source === "string") {
        const url = new URL(source, location.href);
        if (!["https:", "http:"].includes(url.protocol) || url.username || url.password) throw new Error();
        const response = await fetch(url, { credentials: "omit", mode: "cors", signal: AbortSignal.timeout(7000) });
        if (!response.ok || !response.body) throw new Error();
        const reader = response.body.getReader();
        const chunks: ArrayBuffer[] = [];
        let bytes = 0;
        for (;;) {
          const next = await reader.read();
          if (next.done) break;
          bytes += next.value.byteLength;
          if (bytes > maxImageBytes) { await reader.cancel(); throw new Error(); }
          chunks.push(Uint8Array.from(next.value).buffer);
        }
        blob = new Blob(chunks, { type: response.headers.get("content-type")?.split(";")[0] });
      } else blob = source;
      if (!/^image\/(?:png|jpe?g|webp|gif)$/i.test(blob.type) || blob.size > maxImageBytes) throw new Error();
      const bitmap = await createImageBitmap(blob);
      const thumbnail = document.createElement("canvas");
      const scale = Math.min(1, 720 / Math.max(bitmap.width, bitmap.height), (canvasWidth - 20) / bitmap.width, (canvasHeight - 20) / bitmap.height);
      thumbnail.width = Math.max(1, Math.round(bitmap.width * scale));
      thumbnail.height = Math.max(1, Math.round(bitmap.height * scale));
      thumbnail.getContext("2d")?.drawImage(bitmap, 0, 0, thumbnail.width, thumbnail.height);
      bitmap.close();
      let image = thumbnail.toDataURL("image/webp", .8);
      if (!sketchImage.safeParse(image).success) image = thumbnail.toDataURL("image/webp", .55);
      if (!sketchImage.safeParse(image).success) throw new Error();
      const x = Math.round((canvasWidth - thumbnail.width) / 2);
      const y = Math.round((canvasHeight - thumbnail.height) / 2);
      commit({ ...value, strokes: [...value.strokes, { tool: "image", color, width, image, points: [[x, y], [x + thumbnail.width, y + thumbnail.height]] }] });
      setTool("select");
    } catch { setError("Gambar tidak dapat dimuat. Gunakan file PNG, JPG, WebP, GIF, atau URL yang mengizinkan akses lintas situs."); }
    finally { setImageBusy(false); }
  }

  function insert() {
    if (!canvas.current) return;
    if (value.strokes.some(({ image }) => image && !images.current.get(image)?.naturalWidth)) {
      setError("Gambar masih dimuat atau gagal dibaca.");
      return;
    }
    renderSketch(canvas.current, value, images.current);
    const png = canvas.current.toDataURL("image/png");
    if (!sketchPng.safeParse(png).success) { setError("PNG terlalu besar. Kurangi dimensi atau detail gambar lalu coba lagi."); return; }
    if (save(value, png, alt.trim())) close();
    else setError("Artikel mencapai batas ukuran penyimpanan. Kurangi ukuran isi atau jumlah coretan.");
  }

  const groups = [
    { title: "Bentuk", icon: "grid", values: sketchShapes, insert: false },
    { title: "Garis & konektor", icon: "link", values: sketchLines, insert: false },
    { title: "Topologi jaringan", icon: "globe", values: networkSymbols, insert: true },
    { title: "Flowchart", icon: "symbols", values: flowSymbols, insert: true },
  ] as const;
  const selectedTool = tool in basic ? basic[tool as keyof typeof basic][0] : symbols[tool as keyof typeof symbols]?.[0];

  return <Dialog.Root open onOpenChange={(open) => { if (!open) close(); }}>
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-40 bg-slate-950/60" />
      <Dialog.Content className={`fixed inset-0 z-50 m-auto flex min-h-0 flex-col overflow-hidden border border-rule bg-card shadow-xl ${expanded ? "h-dvh w-screen" : "h-[90dvh] w-[calc(100%-1.5rem)] max-w-6xl rounded-card"}`}>
        <header className="flex items-center justify-between gap-2 border-b border-rule p-3 sm:px-5">
          <Dialog.Title className="flex items-center gap-2 font-display text-xl font-bold"><Icon name="brush" />Coret-coretan</Dialog.Title>
          <Dialog.Description className="sr-only">Gambar di kanvas lalu sisipkan ke artikel.</Dialog.Description>
          <div className="flex gap-1">
            <Button variant="outline" aria-label={expanded ? "Keluar layar penuh" : "Layar penuh"} title={expanded ? "Keluar layar penuh" : "Layar penuh"} aria-pressed={expanded} onClick={() => setExpanded(!expanded)}><Icon name="resize" /></Button>
            <Dialog.Close asChild><Button variant="ghost" aria-label="Tutup"><Icon name="close" /></Button></Dialog.Close>
          </div>
        </header>
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3 sm:px-5">
          <div role="group" aria-label="Alat gambar" className="flex flex-wrap items-start gap-1">
            {Object.entries(basic).map(([id, [label, icon]]) => <Button key={id} className="w-10 px-0" variant={tool === id ? "default" : "outline"}
              title={label} aria-label={label} aria-pressed={tool === id} disabled={imageBusy} onClick={() => setTool(id as Tool)}><Icon name={icon} /></Button>)}
            <details ref={gallery} name="paint-menu" className="relative">
              <summary aria-label="Sisipkan gambar" title="Sisipkan gambar" className="grid size-10 cursor-pointer list-none place-items-center rounded-md border border-rule"><Icon name="image" /></summary>
              <div className="z-10 mt-1 grid w-64 gap-2 rounded-lg border border-rule bg-card p-3 shadow-lg sm:absolute">
                <label className="text-sm">Dari file<input className="block w-full text-xs" type="file" accept="image/png,image/jpeg,image/webp,image/gif" disabled={imageBusy}
                  onChange={(event) => { const file = event.target.files?.[0]; if (file) void addImage(file); event.target.value = ""; }} /></label>
                <form className="grid gap-2" onSubmit={(event) => { event.preventDefault(); void addImage(String(new FormData(event.currentTarget).get("url"))); }}>
                  <label className="text-sm">Dari URL<input className={field} name="url" type="url" required /></label>
                  <Button type="submit" disabled={imageBusy}>Tambahkan gambar</Button>
                </form>
              </div>
            </details>
            {groups.map(({ title, icon, values, insert }) => <details key={title} name="paint-menu" className="relative">
              <summary aria-label={title} title={title} className="flex h-10 cursor-pointer list-none items-center gap-1 rounded-md border border-rule px-2"><Icon name={icon} /><Icon name="chevron" small /></summary>
              <div className="z-10 mt-1 grid w-52 gap-1 rounded-lg border border-rule bg-card p-2 shadow-lg sm:absolute">
                {values.map((id) => <Button key={id} variant={tool === id ? "default" : "ghost"} className="justify-start" disabled={imageBusy}
                  onClick={(event) => { if (insert) insertSymbol(id); else setTool(id); event.currentTarget.closest("details")!.open = false; }}>
                  <span className="inline-block w-5 text-center text-lg" aria-hidden="true">{symbols[id][1]}</span>{symbols[id][0]}
                </Button>)}
              </div>
            </details>)}
            <Button variant="ghost" disabled={imageBusy || !history.past.length} aria-label="Urungkan" title="Urungkan" onClick={undo}><Icon name="undo" /></Button>
            <Button variant="ghost" disabled={imageBusy || !history.future.length} aria-label="Ulangi" title="Ulangi" onClick={redo}><Icon name="redo" /></Button>
            <Button variant="ghost" disabled={imageBusy || !value.strokes.length} aria-label="Bersihkan Kanvas" title="Bersihkan Kanvas" onClick={() => commit({ ...value, strokes: [] })}><Icon name="trash" /></Button>
          </div>
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-rule bg-paper p-2 text-sm">
            <span className="font-semibold text-accent">{selectedTool}</span>
            <label className="flex items-center gap-2">Warna<input type="color" value={color} onChange={(event) => setColor(event.target.value)} /></label>
            <div className="flex gap-1" aria-label="Palet warna">
              {colors.map((entry) => <button key={entry} type="button" aria-label={entry} aria-pressed={entry === color} onClick={() => setColor(entry)}
                className="size-6 rounded-full border border-rule outline-offset-2 aria-pressed:outline aria-pressed:outline-2 aria-pressed:outline-focus" style={{ background: entry }} />)}
            </div>
            <label className="flex items-center gap-2">Ketebalan <input type="range" min={1} max={32} value={width} onChange={(event) => setWidth(Number(event.target.value))} />{width}</label>
            <label className="flex items-center gap-2">Latar<SingleSelect size="sm" className="inline-block min-w-0 max-w-full" disabled={imageBusy} value={value.background}
              onValueChange={nextValue => commit({ ...value, background: nextValue as Sketch["background"], backgroundColor: undefined })}>
              {sketchBackgrounds.map((entry) => <option key={entry} value={entry}>{backgrounds[entry]}</option>)}
            </SingleSelect></label>
          </div>
          {tool === "text" && <div className="flex flex-wrap items-end gap-2 text-sm">
            <label className="min-w-40 flex-1">Teks<input className={field} value={text} maxLength={120} onChange={(event) => setText(event.target.value)} /></label>
            <label>Ukuran font<SingleSelect className="mt-1 block min-w-0" value={fontSize} onValueChange={nextValue => setFontSize(Number(nextValue))}>
              {[12, 16, 20, 24, 32, 48, 64, 96, 120].map((entry) => <option key={entry}>{entry}</option>)}
            </SingleSelect></label>
            <label>Gaya font<SingleSelect className="mt-1 block min-w-0" value={font} onValueChange={nextValue => setFont(nextValue as typeof font)}>
              {["sans-serif", "serif", "monospace"].map((entry) => <option key={entry}>{entry}</option>)}
            </SingleSelect></label>
            <Button variant={bold ? "default" : "outline"} title="Tebal" aria-label="Tebal" aria-pressed={bold} onClick={() => setBold(!bold)}><Icon name="bold" /></Button>
            <Button variant={italic ? "default" : "outline"} title="Miring" aria-label="Miring" aria-pressed={italic} onClick={() => setItalic(!italic)}><Icon name="italic" /></Button>
          </div>}
          <div className="flex flex-wrap items-end gap-2 text-sm">
            <label>Template ukuran kanvas<SingleSelect className="mt-1 block min-w-0" value={`${canvasWidth}x${canvasHeight}`} disabled={imageBusy} onValueChange={nextValue => {
              const [w, h] = nextValue.split("x").map(Number);
              size(w, h);
            }}>
              {!sketchSizes.some(([, w, h]) => w === canvasWidth && h === canvasHeight) && <option value={`${canvasWidth}x${canvasHeight}`}>Kustom</option>}
              {sketchSizes.map(([label, w, h]) => <option key={label} value={`${w}x${h}`}>{label} {w}×{h}</option>)}
            </SingleSelect></label>
            {(["Lebar (px)", "Tinggi (px)"] as const).map((label, index) => <label key={label} className="w-24">{label}
              <input key={index ? canvasHeight : canvasWidth} className={field} type="number" min={sketchMin} max={sketchMax}
                defaultValue={index ? canvasHeight : canvasWidth} disabled={imageBusy}
                onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }}
                onBlur={(event) => {
                  const next = clampSize(event.currentTarget.valueAsNumber);
                  if (Number.isFinite(next)) size(index ? canvasWidth : next, index ? next : canvasHeight);
                  event.currentTarget.value = String(Number.isFinite(next) ? next : index ? canvasHeight : canvasWidth);
                }} />
            </label>)}
            <label className="flex items-center gap-2 pb-2">Zoom <input aria-label="Zoom kanvas" type="range" min={50} max={200} step={10} value={zoom} onChange={(event) => setZoom(Number(event.target.value))} />{zoom}%</label>
          </div>
          <div className="max-h-[59dvh] min-h-32 overflow-auto rounded-lg border border-rule bg-paper p-3">
            <div className="group relative" style={{ width: (dragSize?.[0] ?? canvasWidth) * zoom / 100, height: (dragSize?.[1] ?? canvasHeight) * zoom / 100 }}>
              <canvas ref={canvas} width={canvasWidth} height={canvasHeight} aria-label="Kanvas coretan" aria-describedby="paint-keyboard" tabIndex={0}
                className={`block size-full touch-none border border-rule focus-visible:outline-focus ${tool === "select" ? "cursor-move" : "cursor-crosshair"}`}
                onPointerDown={(event) => { if (!imageBusy) draw(event, "start"); }}
                onPointerMove={(event) => draw(event, "move")} onPointerUp={(event) => draw(event, "end")}
                onLostPointerCapture={() => {
                  if (draft.current && canvas.current) {
                    cancelAnimationFrame(frame.current);
                    draft.current = move.current = null;
                    renderSketch(canvas.current, value, images.current);
                  }
                }}
                onKeyDown={(event) => {
                  if (imageBusy) return;
                  if ((event.ctrlKey || event.metaKey) && ["z", "y"].includes(event.key.toLowerCase())) {
                    event.preventDefault();
                    if (event.shiftKey || event.key.toLowerCase() === "y") redo(); else undo();
                  } else if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) {
                    event.preventDefault();
                    const step = event.shiftKey ? 24 : 6;
                    const dx = event.key === "ArrowLeft" ? -step : event.key === "ArrowRight" ? step : 0;
                    const dy = event.key === "ArrowUp" ? -step : event.key === "ArrowDown" ? step : 0;
                    const next: Point = [Math.max(0, Math.min(canvasWidth, cursor[0] + dx)), Math.max(0, Math.min(canvasHeight, cursor[1] + dy))];
                    setCursor(next);
                    stroke(next, "move");
                  } else if (event.key === " " || event.key === "Enter") {
                    event.preventDefault();
                    if (event.repeat) return;
                    if (draft.current) stroke(cursor, "end");
                    else {
                      stroke(cursor, "start");
                      if (tool === "text") stroke(cursor, "end");
                    }
                  }
                }} />
              <span aria-hidden="true" className="pointer-events-none absolute hidden size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-accent bg-card group-has-[:focus-visible]:block"
                style={{ left: 100 * cursor[0] / canvasWidth + "%", top: 100 * cursor[1] / canvasHeight + "%" }} />
              {([["width", "kanan", "right-0 top-1/2 cursor-ew-resize"], ["height", "bawah", "bottom-0 left-1/2 cursor-ns-resize"],
                ["both", "pojok", "bottom-0 right-0 cursor-nwse-resize"]] as const).map(([axis, label, position]) => <button key={axis} type="button" tabIndex={-1}
                  aria-label={`Tarik ukuran kanvas dari ${label}`} title={`Tarik ukuran kanvas dari ${label}`} className={`absolute size-5 touch-none rounded border border-rule bg-card text-accent ${position}`}
                  disabled={imageBusy} onPointerDown={(event) => resizeCanvas(event, axis, "start")} onPointerMove={(event) => resizeCanvas(event, axis, "move")}
                  onPointerUp={(event) => resizeCanvas(event, axis, "end")} onLostPointerCapture={() => { resize.current = null; setDragSize(undefined); }}><Icon name="resize" small /></button>)}
            </div>
          </div>
          <p id="paint-keyboard" className="sr-only">Gunakan tombol panah untuk menggeser penunjuk. Tekan Spasi atau Enter untuk mulai dan selesai menggambar.</p>
          {error && <p role="alert" className="text-sm text-[var(--color-danger)]">{error}</p>}
        </div>
        <footer className="flex flex-wrap items-end justify-between gap-2 border-t border-rule p-3 sm:px-5">
          <label className="min-w-32 flex-1 text-sm">Teks alternatif<input className={field} value={alt} maxLength={500} onChange={(event) => setAlt(event.target.value)} /></label>
          <Button disabled={imageBusy || (initial === empty && !value.strokes.length)} onClick={insert}>{initial === empty ? "Sisipkan ke Artikel" : "Perbarui Coretan"}</Button>
        </footer>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
