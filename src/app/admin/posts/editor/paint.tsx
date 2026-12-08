"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { sketchBackgrounds, sketchHeight, sketchInput, sketchPng, sketchWidth, type Sketch } from "@/lib/sketch-input";
import { field } from "../../client";

type Stroke = Sketch["strokes"][number];
type Point = Stroke["points"][number];
const tools: Record<Stroke["tool"], string> = {
  pen: "Kuas", line: "Garis", rectangle: "Persegi", ellipse: "Lingkaran", arrow: "Panah", text: "Teks", eraser: "Penghapus",
};
const backgrounds = { white: "Putih", transparent: "Transparan", grid: "Grid" };
const colors = ["#0f172a", "#0369a1", "#b91c1c", "#15803d", "#b45309", "#7e22ce", "#ffffff"];
const empty: Sketch = { background: "white", strokes: [] };

function drawStroke(ctx: CanvasRenderingContext2D, stroke: Stroke) {
  const { tool, color, width, points, text } = stroke;
  const [x, y] = points[0];
  const [endX, endY] = points.at(-1)!;
  ctx.globalCompositeOperation = tool === "eraser" ? "destination-out" : "source-over";
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y);
  switch (tool) {
    case "pen":
    case "eraser":
      if (points.length === 1) ctx.lineTo(x + 0.01, y);
      else for (const [px, py] of points.slice(1)) ctx.lineTo(px, py);
      break;
    case "line":
      ctx.lineTo(endX, endY);
      break;
    case "rectangle":
      ctx.rect(x, y, endX - x, endY - y);
      break;
    case "ellipse":
      ctx.beginPath();
      ctx.ellipse((x + endX) / 2, (y + endY) / 2, Math.abs(endX - x) / 2, Math.abs(endY - y) / 2, 0, 0, 2 * Math.PI);
      break;
    case "arrow": {
      const angle = Math.atan2(endY - y, endX - x);
      const length = Math.max(12, width * 3);
      ctx.lineTo(endX, endY);
      for (const direction of [-1, 1]) {
        const wing = angle + direction * Math.PI / 6;
        ctx.moveTo(endX, endY);
        ctx.lineTo(endX - Math.cos(wing) * length, endY - Math.sin(wing) * length);
      }
      break;
    }
    case "text":
      ctx.font = Math.max(14, width * 4) + "px sans-serif";
      ctx.textBaseline = "top";
      ctx.fillText(text ?? "", x, y, Math.max(1, sketchWidth - x));
      return;
  }
  ctx.stroke();
}

function renderSketch(canvas: HTMLCanvasElement, sketch: Sketch, pending?: Stroke) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.clearRect(0, 0, sketchWidth, sketchHeight);
  for (const stroke of sketch.strokes) drawStroke(ctx, stroke);
  if (pending) drawStroke(ctx, pending);
  ctx.globalCompositeOperation = "destination-over";
  if (sketch.background === "grid") {
    ctx.beginPath();
    ctx.strokeStyle = "#dbe5ef";
    ctx.lineWidth = 1;
    for (let x = 0; x < sketchWidth; x += 24) { ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, sketchHeight); }
    for (let y = 0; y < sketchHeight; y += 24) { ctx.moveTo(0, y + 0.5); ctx.lineTo(sketchWidth, y + 0.5); }
    ctx.stroke();
  }
  if (sketch.background !== "transparent") {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, sketchWidth, sketchHeight);
  }
  ctx.globalCompositeOperation = "source-over";
}

export function PaintDialog({ initial = empty, initialAlt = "", save, close }: {
  initial?: Sketch; initialAlt?: string; save: (state: Sketch, png: string, alt: string) => boolean; close: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const draft = useRef<Stroke>(null);
  const frame = useRef<number>(0);
  const [history, setHistory] = useState({ past: [] as Sketch[], value: initial, future: [] as Sketch[] });
  const [tool, setTool] = useState<Stroke["tool"]>("pen");
  const [color, setColor] = useState(colors[0]);
  const [width, setWidth] = useState(4);
  const [text, setText] = useState("");
  const [cursor, setCursor] = useState<Point>([sketchWidth / 2, sketchHeight / 2]);
  const [alt, setAlt] = useState(initialAlt);
  const [expanded, setExpanded] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (canvas.current) renderSketch(canvas.current, history.value);
    return () => cancelAnimationFrame(frame.current);
  }, [history.value]);

  function commit(value: Sketch) {
    setHistory((current) => ({ past: [...current.past.slice(-29), current.value], value, future: [] }));
  }

  function undo() {
    setHistory(({ past, value, future }) => !past.length ? { past, value, future } :
      { past: past.slice(0, -1), value: past.at(-1)!, future: [value, ...future] });
  }

  function redo() {
    setHistory(({ past, value, future }) => !future.length ? { past, value, future } :
      { past: [...past, value], value: future[0], future: future.slice(1) });
  }

  function stroke(point: Point, phase: "start" | "move" | "end") {
    if (!canvas.current) return;
    if (phase === "start") {
      if (draft.current || (tool === "text" && !text.trim())) return;
      draft.current = { tool, color, width, points: [point], ...(tool === "text" && { text: text.trim() }) };
    } else {
      const pending = draft.current;
      if (!pending) return;
      if (pending.tool === "pen" || pending.tool === "eraser") {
        if (pending.points.length < 2000) pending.points.push(point);
      } else if (pending.tool !== "text") pending.points[1] = point;
      if (phase === "end") {
        draft.current = null;
        const value = { ...history.value, strokes: [...history.value.strokes, pending] };
        if (sketchInput.safeParse(value).success) { commit(value); setError(""); }
        else {
          renderSketch(canvas.current, history.value);
          setError("Kanvas mencapai batas goresan. Urungkan atau bersihkan beberapa goresan.");
        }
        return;
      }
    }
    cancelAnimationFrame(frame.current);
    const target = canvas.current;
    frame.current = requestAnimationFrame(() => renderSketch(target, history.value, draft.current ?? undefined));
  }

  function draw(event: PointerEvent<HTMLCanvasElement>, phase: "start" | "move" | "end") {
    const target = event.currentTarget;
    if (phase === "start") {
      if (event.button !== 0 || draft.current) return;
      target.setPointerCapture(event.pointerId);
    } else if (!target.hasPointerCapture(event.pointerId)) return;
    const box = target.getBoundingClientRect();
    stroke([
      Math.round(Math.max(0, Math.min(sketchWidth, (event.clientX - box.left) / box.width * sketchWidth))),
      Math.round(Math.max(0, Math.min(sketchHeight, (event.clientY - box.top) / box.height * sketchHeight))),
    ], phase);
  }

  function insert() {
    if (!canvas.current) return;
    renderSketch(canvas.current, history.value);
    const png = canvas.current.toDataURL("image/png");
    if (!sketchPng.safeParse(png).success) { setError("Gambar terlalu besar. Kurangi jumlah goresan lalu coba lagi."); return; }
    if (save(history.value, png, alt.trim())) close();
    else setError("Artikel mencapai batas ukuran penyimpanan. Kurangi ukuran isi atau jumlah coretan.");
  }

  return <Dialog.Root open onOpenChange={(open) => { if (!open) close(); }}>
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-40 bg-slate-950/60" />
      <Dialog.Content className={`fixed inset-0 z-50 m-auto flex min-h-0 flex-col overflow-hidden rounded-card border border-rule bg-card shadow-xl ${expanded ? "h-[90dvh] w-[95vw]" : "h-fit max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-4xl"}`}>
        <header className="flex items-center justify-between gap-2 border-b border-rule p-3 sm:px-5">
          <Dialog.Title className="flex items-center gap-2 font-display text-xl font-bold"><Icon name="brush" />Coret-coretan</Dialog.Title>
          <Dialog.Description className="sr-only">Gambar di kanvas lalu sisipkan ke artikel.</Dialog.Description>
          <div className="flex gap-1">
            <Button variant="outline" aria-pressed={expanded} onClick={() => setExpanded(!expanded)}>{expanded ? "Perkecil" : "Perbesar"}</Button>
            <Dialog.Close asChild><Button variant="ghost" aria-label="Tutup">×</Button></Dialog.Close>
          </div>
        </header>
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-auto p-3 sm:px-5">
          <div role="group" aria-label="Alat gambar" className="flex flex-wrap items-center gap-1">
            {Object.entries(tools).map(([id, label]) => <Button key={id} variant={tool === id ? "default" : "outline"}
              aria-pressed={tool === id} onClick={() => setTool(id as Stroke["tool"])}>{label}</Button>)}
            <Button variant="ghost" disabled={!history.past.length} aria-label="Urungkan" onClick={undo}><Icon name="undo" /></Button>
            <Button variant="ghost" disabled={!history.future.length} aria-label="Ulangi" onClick={redo}><Icon name="redo" /></Button>
            <Button variant="ghost" disabled={!history.value.strokes.length} onClick={() => commit({ ...history.value, strokes: [] })}>Bersihkan Kanvas</Button>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <label className="flex items-center gap-2">Warna<input type="color" value={color} onChange={(event) => setColor(event.target.value)} /></label>
            <div className="flex gap-1" aria-label="Palet warna">
              {colors.map((value) => <button key={value} type="button" aria-label={value} aria-pressed={value === color} onClick={() => setColor(value)}
                className="size-6 rounded-full border border-rule outline-offset-2 aria-pressed:outline aria-pressed:outline-2 aria-pressed:outline-focus" style={{ background: value }} />)}
            </div>
            <label className="flex items-center gap-2">Ketebalan <input type="range" min={1} max={32} value={width} onChange={(event) => setWidth(Number(event.target.value))} />{width}</label>
            <label className="flex items-center gap-2">Latar <select className="rounded border border-rule bg-card p-1" value={history.value.background}
              onChange={(event) => commit({ ...history.value, background: event.target.value as Sketch["background"] })}>
              {sketchBackgrounds.map((value) => <option key={value} value={value}>{backgrounds[value]}</option>)}
            </select></label>
            {tool === "text" && <label className="flex items-center gap-2">Teks singkat<input className={field} value={text} maxLength={120} onChange={(event) => setText(event.target.value)} /></label>}
          </div>
          <div className="grid min-h-32 flex-1 place-items-center overflow-auto rounded border border-rule bg-paper p-2">
            <div className="group relative max-w-full" style={{ width: expanded ? "clamp(10rem, calc((90dvh - 14rem) * 16 / 9), 100%)" : "100%" }}>
            <canvas ref={canvas} width={sketchWidth} height={sketchHeight} aria-label="Kanvas coretan" aria-describedby="paint-keyboard" tabIndex={0}
              className="block h-auto w-full touch-none cursor-crosshair rounded border border-rule focus-visible:outline-focus"
              onPointerDown={(event) => draw(event, "start")} onPointerMove={(event) => draw(event, "move")} onPointerUp={(event) => draw(event, "end")}
              onLostPointerCapture={() => { if (draft.current && canvas.current) { draft.current = null; renderSketch(canvas.current, history.value); } }}
              onKeyDown={(event) => {
                if ((event.ctrlKey || event.metaKey) && ["z", "y"].includes(event.key.toLowerCase())) {
                  event.preventDefault();
                  if (event.shiftKey || event.key.toLowerCase() === "y") redo(); else undo();
                } else if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) {
                  event.preventDefault();
                  const step = event.shiftKey ? 24 : 6;
                  const dx = event.key === "ArrowLeft" ? -step : event.key === "ArrowRight" ? step : 0;
                  const dy = event.key === "ArrowUp" ? -step : event.key === "ArrowDown" ? step : 0;
                  const next: Point = [Math.max(0, Math.min(sketchWidth, cursor[0] + dx)), Math.max(0, Math.min(sketchHeight, cursor[1] + dy))];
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
                style={{ left: 100 * cursor[0] / sketchWidth + "%", top: 100 * cursor[1] / sketchHeight + "%" }} />
            </div>
          </div>
          <p id="paint-keyboard" className="sr-only">Gunakan tombol panah untuk menggeser penunjuk. Tekan Spasi atau Enter untuk mulai dan selesai menggambar.</p>
          {error && <p role="alert" className="text-sm text-[var(--color-danger)]">{error}</p>}
        </div>
        <footer className="flex flex-wrap items-end justify-between gap-2 border-t border-rule p-3 sm:px-5">
          <label className="flex-1 text-sm">Teks alternatif<input className={field} value={alt} maxLength={500} onChange={(event) => setAlt(event.target.value)} /></label>
          <Button disabled={initial === empty && !history.value.strokes.length} onClick={insert}>{initial === empty ? "Sisipkan ke Artikel" : "Perbarui Coretan"}</Button>
        </footer>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
