"use client";

import { SingleSelect } from "@/components/ui/single-select";
import { useState } from "react";
import { commentPreferences, defaultCommentSettings, type CommentSettings } from "@/lib/comment-settings";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Card } from "@/components/ui/surface";
import { useConfirmDelete } from "../confirm-delete";
import { SaveBar } from "../ui/controls";
import { field } from "../client";

const modes = { manual: "Perlu Persetujuan Admin", auto: "Otomatis Terima",
  trusted: "Otomatis Terima untuk Email Terverifikasi (Pernah Disetujui)", closed: "Tutup Komentar Global" } as const;
const links = { reject: "Tolak Semua Tautan", moderate: "Tahan ke Moderasi jika Ada Tautan", limit: "Maksimal N Tautan", allow: "Izinkan" } as const;
const actions = { reject: "Langsung Tolak (Ditolak/Spam)", moderate: "Tahan ke Antrean Moderasi" } as const;

function FilterEntries({ label, values, disabled, max, normalize, change }: {
  label: string; values: string[]; disabled: boolean; max: number; normalize: (value: string) => string; change: (values: string[]) => void;
}) {
  const [entry, setEntry] = useState("");
  const [query, setQuery] = useState("");
  const candidate = normalize(entry);
  const valid = candidate && !values.some((value) => value.toLowerCase() === candidate.toLowerCase());
  function add() {
    if (!valid || disabled) return;
    change([...values, candidate]);
    setEntry("");
  }
  return <details className="min-w-0 space-y-2">
    <summary className="cursor-pointer font-medium">{label} ({values.length})</summary>
    {!!values.length && <input type="search" className={field} aria-label={`Cari ${label.toLowerCase()}`} value={query}
      onChange={(event) => setQuery(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") event.preventDefault(); }} />}
    <label className="flex flex-col gap-2 text-sm font-medium">{label}
      <span className="flex gap-2">
        <input className={field} value={entry} maxLength={max} disabled={disabled}
          onChange={(event) => setEntry(event.target.value)} onKeyDown={(event) => {
            if (event.key === "Enter") { event.preventDefault(); add(); }
          }} />
        <Button variant="outline" aria-label={`Tambahkan ${label.toLowerCase()}`} disabled={disabled || !valid} onClick={add}><Icon name="plus" /></Button>
      </span>
    </label>
    <ul className="flex max-h-36 flex-wrap content-start gap-1.5 overflow-y-auto rounded-md border border-rule bg-paper p-2" aria-label={`Daftar ${label.toLowerCase()}`}>
      {values.filter((value) => value.toLowerCase().includes(query.trim().toLowerCase())).map((value) => <li key={value} className="flex max-w-full items-center gap-1 rounded-full border border-rule bg-card pl-2 text-xs">
        <span className="break-all">{value}</span>
        <Button variant="ghost" className="min-h-7 min-w-7 rounded-full px-1" aria-label={`Hapus ${value}`} disabled={disabled}
          onClick={() => change(values.filter((item) => item !== value))}><Icon name="close" small /></Button>
      </li>)}
    </ul>
  </details>;
}

export function ModerationSettings({ settings, disabled, save }: {
  settings: CommentSettings; disabled: boolean; save: (data: object) => Promise<boolean>;
}) {
  const [values, setValues] = useState(settings);
  const [error, setError] = useState("");
  const { confirmDelete, confirmation } = useConfirmDelete();
  const dirty = JSON.stringify(values) !== JSON.stringify(settings);
  function set<K extends keyof CommentSettings>(key: K, value: CommentSettings[K]) {
    setValues((current) => ({ ...current, [key]: value }));
    setError("");
  }
  function choice<K extends "mode" | "linkPolicy" | "filterAction">(key: K, label: string, options: Record<CommentSettings[K], string>) {
    return <label className="block min-w-0 text-sm font-medium"><span className="mb-1.5 block">{label}</span>
      <SingleSelect variant="surface" className="block min-w-0" triggerClassName="h-10 box-border rounded-lg !border-rule hover:!border-accent" value={values[key]} onValueChange={nextValue => set(key, nextValue as CommentSettings[K])}>
        {Object.entries(options).map(([id, name]) => <option key={id} value={id}>{String(name)}</option>)}
      </SingleSelect>
    </label>;
  }
  function number(key: "maxDepth" | "closeAfterDays" | "cooldownSeconds" | "hourlyLimit" | "duplicateSeconds" | "maxLinks" | "minLength" | "maxLength",
    label: string, min: number, max: number, inactive = false) {
    return <label className="block min-w-0 text-sm font-medium"><span className="mb-1.5 block">{label}</span>
      <input className={field + " h-10 box-border rounded-lg"} type="number" min={min} max={max} required disabled={inactive} value={Number.isNaN(values[key]) ? "" : values[key]}
        onChange={(event) => { set(key, event.target.valueAsNumber); }} />
    </label>;
  }
  function toggle(key: "requireEmail" | "allowAnonymous" | "nestedReplies" | "antiBot" | "blockCaps", label: string) {
    return <label className="flex items-start gap-2 text-sm font-medium">
      <input type="checkbox" role="switch" className="mt-0.5 size-4 shrink-0 accent-accent" checked={values[key]}
        onChange={(event) => set(key, event.target.checked)} />{label}
    </label>;
  }
  const group = "space-y-4 rounded-lg border border-rule bg-card p-4";
  return <Card className="mx-auto max-w-[720px] p-4 sm:p-5">
    {confirmation}
    <form className="space-y-4" onSubmit={(event) => {
      event.preventDefault();
      const parsed = commentPreferences.safeParse(values);
      if (!parsed.success) { setError("Periksa batas karakter serta daftar kata dan domain."); return; }
      void save({ action: "settings", ...parsed.data });
    }}>
      <fieldset disabled={disabled} className="grid min-w-0 gap-4 md:grid-cols-2">
        <section className={group} aria-labelledby="moderation-policy">
          <h2 id="moderation-policy" className="flex items-center gap-2 border-b border-rule pb-2 font-display font-semibold"><Icon name="settings" />Alur & Kebijakan Moderasi</h2>
          {choice("mode", "Mode komentar", modes)}
          {values.mode === "trusted" && <p className="text-xs text-muted">Komentar diterima otomatis jika email pernah disetujui dari browser ini, atau cocok dengan email akun aktif yang pernah disetujui.</p>}
          {toggle("requireEmail", "Wajibkan Email Valid")}
          {toggle("allowAnonymous", "Izinkan Komentar Anonim")}
          {toggle("nestedReplies", "Izinkan Balasan Bertingkat (Nested Reply)")}
          <div className="grid items-end gap-3 sm:grid-cols-2">
            {number("maxDepth", "Kedalaman Maksimal Balasan", 1, 5, !values.nestedReplies)}
            {number("closeAfterDays", "Tutup Otomatis Komentar pada Artikel Lama (hari, 0 = nonaktif)", 0, 36500)}
          </div>
        </section>
        <section className={group} aria-labelledby="moderation-safety">
          <h2 id="moderation-safety" className="flex items-center gap-2 border-b border-rule pb-2 font-display font-semibold"><Icon name="lock" />Keamanan, Rate Limit, & Anti-Bot</h2>
          {number("cooldownSeconds", "Jeda Pengiriman Komentar / Cooldown (detik)", 0, 3600)}
          {number("hourlyLimit", "Maksimal Komentar per Jam per Pengguna", 1, 100)}
          {number("duplicateSeconds", "Jeda Komentar Berulang / Duplikat (detik)", 0, 3600)}
          {toggle("antiBot", "Aktifkan Proteksi Anti-Bot (Honeypot & Timer Minimum 3 Detik)")}
        </section>
        <section className={group} aria-labelledby="moderation-filters">
          <h2 id="moderation-filters" className="flex items-center gap-2 border-b border-rule pb-2 font-display font-semibold"><Icon name="filter" />Kontrol Tautan, Karakter, & Tindakan Filter</h2>
          {choice("linkPolicy", "Kebijakan Tautan (URL)", links)}
          {values.linkPolicy === "limit" && number("maxLinks", "Maksimal Tautan", 0, 50)}
          <div className="grid grid-cols-2 items-end gap-3">{number("minLength", "Minimal Karakter", 1, 2000)}{number("maxLength", "Maksimal Karakter", 1, 2000)}</div>
          {toggle("blockCaps", "Blokir Huruf Kapital Berlebihan (CAPS LOCK Spam)")}
          {choice("filterAction", "Tindakan Saat Kena Filter", actions)}
        </section>
        <section className={group} aria-labelledby="moderation-spam">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule pb-2">
            <h2 id="moderation-spam" className="flex items-center gap-2 font-display font-semibold"><Icon name="archive" />Filter Spam</h2>
            <span className="rounded-full border border-rule bg-card px-2 py-0.5 text-xs text-muted">{values.words.length} kata aktif</span>
          </div>
          <FilterEntries label="Kata kunci terlarang" values={values.words} disabled={disabled} max={80} normalize={(value) => value.trim()}
            change={(words) => set("words", words)} />
          <FilterEntries label="Domain email sekali pakai" values={values.domains} disabled={disabled} max={253}
            normalize={(value) => /^[a-z0-9.-]+$/i.test(value.trim()) ? value.trim().toLowerCase() : ""}
            change={(domains) => set("domains", domains)} />
        </section>
      </fieldset>
      {error && <p role="alert" className="text-sm text-[var(--color-danger)]">{error}</p>}
      <SaveBar dirty={dirty} saving={disabled} />
        <Button variant="outline" disabled={disabled} onClick={() => confirmDelete({
          title: "Reset pengaturan komentar?",
          label: "Reset pengaturan",
          description: "Pengaturan komentar saat ini akan diganti dengan nilai bawaan.",
          onConfirm: () => { void save({ action: "reset_settings" }).then((ok) => {
            if (ok) { setValues(defaultCommentSettings); setError(""); }
          }); },
        })}><Icon name="refresh" />Reset Default</Button>
    </form>
  </Card>;
}
