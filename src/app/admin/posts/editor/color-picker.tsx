"use client";

import { useState, type PointerEvent } from "react";
import { twMerge } from "tailwind-merge";
import { Button } from "@/components/ui/button";
import { cssColor, hexColor } from "@/editor/appearance";
import { highlightColor, highlightTokens } from "@/editor/extensions";
import { field } from "../../client";
import { ToolbarPopup } from "./toolbar-controls";
import { ToolbarIcon } from "./toolbar-icons";

type PaletteColor = { label: string; css: string; token?: string; color?: string };
const accents = [
  ["Merah terang", "#DC2626", "#FCA5A5"], ["Jingga terang", "#EA580C", "#FDBA74"],
  ["Amber", "#B45309", "#FDE68A"], ["Lime", "#4D7C0F", "#D9F99D"],
  ["Zamrud", "#047857", "#A7F3D0"], ["Teal", "#0F766E", "#99F6E4"],
  ["Sian", "#0E7490", "#A5F3FC"], ["Biru terang", "#2563EB", "#BFDBFE"],
  ["Indigo", "#4338CA", "#C7D2FE"], ["Violet", "#7C3AED", "#DDD6FE"],
  ["Fuchsia", "#A21CAF", "#F5D0FE"], ["Merah muda", "#BE185D", "#FBCFE8"],
  ["Abu-abu gelap", "#334155", "#CBD5E1"], ["Putih", "#FFFFFF", "#FFFFFF"],
] as const;
const textTokens = [["Ocean", "accent"], ["Teks", "ink"], ["Abu-abu", "muted"],
  ["Hijau", "success"], ["Merah", "danger"], ["Cokelat", "warning"]] as const;
const highlightNames = ["Biru", "Kuning", "Hijau", "Merah", "Oranye", "Ungu"];
const colorField = twMerge(field, "min-w-0 px-1 py-1");
const textPalette: PaletteColor[] = [
  ...textTokens.map(([label, token]) => ({ label, token, css: "var(--color-" + token + ")" })),
  ...accents.map(([label, color]) => ({ label, color, css: color })),
];
const highlightPalette: PaletteColor[] = [
  ...highlightTokens.map((token, index) => ({ label: highlightNames[index], token, css: highlightColor(token) })),
  ...accents.map(([label, , color]) => ({ label, color, css: color })),
];

type HSV = { h: number; s: number; v: number };
const clamp = (number: number, max: number) => Math.max(0, Math.min(number, max));
const toRGB = (hex: string) => [1, 3, 5].map((index) => Number.parseInt(hex.slice(index, index + 2), 16));
const toHex = (rgb: number[]) => "#" + rgb.map((value) => Math.round(value).toString(16).padStart(2, "0")).join("").toUpperCase();

function toHSV(hex: string): HSV {
  const [r, g, b] = toRGB(hex).map((value) => value / 255);
  const v = Math.max(r, g, b);
  const d = v - Math.min(r, g, b);
  const h = !d ? 0 : v === r ? (g - b) / d : v === g ? 2 + (b - r) / d : 4 + (r - g) / d;
  return { h: (h * 60 + 360) % 360, s: v ? d / v : 0, v };
}

function hsvHex({ h, s, v }: HSV) {
  const x = h % 360 / 60;
  const tone = (offset: number) => {
    const k = (offset + x) % 6;
    return 255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1)));
  };
  return toHex([tone(5), tone(3), tone(1)]);
}

function currentHex(css: string | undefined) {
  if (!css) return "#0EA5E9";
  if (css.startsWith("#")) return hexColor(css) ?? "#0EA5E9";
  const theme = getComputedStyle(document.documentElement);
  const variable = /^var\((--[\w-]+)\)$/.exec(css);
  const lightDark = /^light-dark\((#[a-f\d]{6}), (#[a-f\d]{6})\)$/i.exec(css);
  const value = variable ? theme.getPropertyValue(variable[1]).trim() : lightDark?.[theme.colorScheme === "dark" ? 2 : 1];
  return value ? hexColor(value) ?? cssColor(value) ?? "#0EA5E9" : "#0EA5E9";
}

function ColorFields({ type, current, apply }: {
  type: "text" | "highlight"; current: { token?: string; color?: string };
  apply: (choice?: PaletteColor) => void;
}) {
  const palette = type === "text" ? textPalette : highlightPalette;
  const selected = palette.find(({ token, color }) => current.color ? color === current.color : !!current.token && token === current.token);
  const [initial] = useState(() => currentHex(current.color ?? selected?.css));
  const [hsv, setHSV] = useState(() => toHSV(initial));
  const [hex, setHex] = useState(initial);
  const [rgb, setRGB] = useState(() => toRGB(initial).map(String));
  const [invalid, setInvalid] = useState(false);
  const live = hsvHex(hsv);

  function sync(value: string, keepHue?: HSV) {
    setHSV(keepHue ?? toHSV(value));
    setHex(value);
    setRGB(toRGB(value).map(String));
    setInvalid(false);
  }

  function choosePoint(event: PointerEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const next = { ...hsv, s: clamp((event.clientX - rect.left) / rect.width, 1), v: 1 - clamp((event.clientY - rect.top) / rect.height, 1) };
    sync(hsvHex(next), next);
  }

  return <div className="w-64 max-w-full space-y-2">
    <Button variant="ghost" className="min-h-8 px-2 py-1 text-xs" onClick={() => apply()}>
      {type === "text" ? "Warna default" : "Tanpa sorotan"}
    </Button>
    <div role="group" aria-label="20 warna preset" className="grid grid-cols-10 gap-0.5">
      {palette.map((item) => <button key={item.label} type="button" aria-label={item.label} title={item.label} aria-pressed={selected === item}
        className={"h-6 rounded border focus-visible:outline focus-visible:outline-focus " + (selected === item ? "border-accent ring-1 ring-accent" : "border-rule")}
        style={{ backgroundColor: item.css }} onClick={() => apply(item)} />)}
    </div>
    <div tabIndex={0} role="slider" aria-label="Saturasi dan kecerahan warna" aria-valuemin={0} aria-valuemax={100}
      aria-valuenow={Math.round(hsv.s * 100)} aria-valuetext={"Saturasi " + Math.round(hsv.s * 100) + "%, kecerahan " + Math.round(hsv.v * 100) + "%"}
      className="relative h-24 touch-none rounded border border-rule focus-visible:outline focus-visible:outline-focus"
      style={{ background: "linear-gradient(transparent, #000), linear-gradient(to right, #fff, hsl(" + hsv.h + " 100% 50%))" }}
      onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); choosePoint(event); }}
      onPointerMove={(event) => { if (event.currentTarget.hasPointerCapture(event.pointerId)) choosePoint(event); }}
      onKeyDown={(event) => {
        if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)) return;
        event.preventDefault();
        const step = event.shiftKey ? 0.1 : 0.02;
        const next = { ...hsv, s: clamp(hsv.s + (event.key === "ArrowRight" ? step : event.key === "ArrowLeft" ? -step : 0), 1),
          v: clamp(hsv.v + (event.key === "ArrowUp" ? step : event.key === "ArrowDown" ? -step : 0), 1) };
        sync(hsvHex(next), next);
      }}>
      <span aria-hidden="true" className="pointer-events-none absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow"
        style={{ left: hsv.s * 100 + "%", top: (1 - hsv.v) * 100 + "%" }} />
    </div>
    <input type="range" aria-label="Hue" min={0} max={360} value={Math.round(hsv.h)}
      className="h-3 w-full cursor-pointer appearance-none rounded-full focus-visible:outline-focus [&::-moz-range-thumb]:size-3 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border [&::-moz-range-thumb]:border-ink [&::-moz-range-thumb]:bg-card [&::-webkit-slider-thumb]:size-3 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border [&::-webkit-slider-thumb]:border-ink [&::-webkit-slider-thumb]:bg-card"
      style={{ background: "linear-gradient(to right, red, yellow, lime, cyan, blue, magenta, red)" }}
      onChange={(event) => {
        const next = { ...hsv, h: Number(event.target.value), s: hsv.s || 1, v: hsv.v || 1 };
        sync(hsvHex(next), next);
      }} />
    <form className="space-y-2" onSubmit={(event) => {
      event.preventDefault();
      if (invalid) return;
      apply({ label: live, color: live, css: live });
    }}>
      <div className="grid grid-cols-[1.5fr_repeat(3,1fr)] gap-1 text-xs">
        <label>HEX<input className={colorField} value={hex} maxLength={7} onChange={(event) => {
          const value = event.target.value;
          const next = /^#?[a-f\d]{6}$/i.test(value) ? hexColor(value) : undefined;
          if (next) sync(next);
          else { setHex(value); setInvalid(true); }
        }} onBlur={() => { const next = hexColor(hex); if (invalid && next) sync(next); }} /></label>
        {["R", "G", "B"].map((channel, index) => <label key={channel}>{channel}<input className={colorField}
          type="number" min={0} max={255} value={rgb[index]} onChange={(event) => {
            const next = rgb.map((value, i) => i === index ? event.target.value : value);
            if (next.every((value) => /^\d+$/.test(value) && Number(value) <= 255)) sync(toHex(next.map(Number)));
            else { setRGB(next); setInvalid(true); }
          }} /></label>)}
      </div>
      <div className="flex items-center justify-between gap-2">
        <span aria-label={"Pratinjau " + live} className="size-7 rounded border border-rule" style={{ backgroundColor: live }} />
        <Button type="submit" disabled={invalid} className="min-h-8 px-2 py-1 text-xs">Terapkan</Button>
      </div>
    </form>
  </div>;
}

export function ColorPicker({ type, current, change }: {
  type: "text" | "highlight"; current: { token?: string; color?: string };
  change: (choice?: { token?: string; color?: string }) => void;
}) {
  const text = type === "text";
  const color = current.color ?? (text ? textPalette : highlightPalette).find(({ token }) => !!token && token === current.token)?.css;
  return <ToolbarPopup label={text ? "Warna Teks" : "Warna Sorotan"} active={!!color}
    trigger={<><span className="relative inline-flex pb-0.5">
      <ToolbarIcon name={text ? "textColor" : "highlight"} />
      <span aria-hidden="true" className="absolute inset-x-0.5 bottom-0 h-0.5 rounded bg-current" style={{ backgroundColor: color }} />
    </span><ToolbarIcon name="chevron" small /></>}>
    {(close) => <ColorFields type={type} current={current} apply={(choice) => {
      close();
      change(choice && { token: choice.token, color: choice.color });
    }} />}
  </ToolbarPopup>;
}
