"use client";
import { SingleSelect } from "@/components/ui/single-select";
import Link from "next/link";
import { useEffect, useState, type MouseEvent } from "react";
import { slug } from "@/lib/article-input";
import { automaticPermalink, bloggerArticlePath } from "@/lib/permalink";
import { Card } from "@/components/ui/surface";
import { field } from "../../client";
import { MultiSelect } from "../../ui/multi-select";
import { useDashboardEnglish } from "../../language";
import { CategoryCombobox } from "./category-combobox";
import { CoverManager } from "./cover-manager";
import { verifyPermalink } from "../actions";
import { PublicationPicker } from "./publication-picker";
import { ToolbarControl } from "./toolbar-controls";
import { ToolbarIcon } from "./toolbar-icons";
import type { Draft, Saved, Tag } from "./model";

export type Option = { id: string; label: string };
type Props = {
  draft: Draft; saved?: Saved; date: string; onDate: (value: string) => void; onChange: (fields: Partial<Draft>) => void;
  editable: boolean; canUpload: boolean; onCoverUpload: (busy: boolean) => void; any: boolean; categories: Option[]; series: Option[]; authors: Option[];
  translation?: Option; canManage: boolean;
  siteBase: string; onPermalinkClick: (event: MouseEvent<HTMLAnchorElement>) => void;
};

const settingsField = field + " min-h-10";

function SelectOption({ label, value, list, onChange, surface }:
  { label: string; value?: string | null; list: Option[]; surface?: boolean; onChange: (value: string | null) => void }) {
  const placeholder = `Pilih ${label.toLowerCase()}`;
  return <label className="grid min-w-0 gap-2">{label}<SingleSelect aria-label={label}
    variant={surface ? "surface" : "solid"} placeholder={surface ? placeholder : undefined}
    className={surface ? "flex min-w-0" : "mt-1 block min-w-0"} value={value ?? ""} onValueChange={nextValue => onChange(nextValue || null)}>
    <option value="">{placeholder}</option>
    {list.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
  </SingleSelect></label>;
}

const tagName = (tag: Tag) => tag.name;
async function loadTags(q: string, signal: AbortSignal): Promise<Tag[]> {
  const response = await fetch("/api/admin/tags?" + new URLSearchParams({ q, limit: "50" }), { signal });
  if (!response.ok) throw new Error("Tag lookup failed");
  return response.json();
}

function Tags({ values, onChange, disabled }: { values: Tag[]; onChange: (values: Tag[]) => void; disabled: boolean }) {
  const en = useDashboardEnglish();
  return <MultiSelect label={en ? "Tags" : "Tag"} values={values} onChange={onChange} disabled={disabled}
    getLabel={tagName} loadOptions={loadTags} createOption={name => ({ name })} limit={10} maxLength={60}
    testId="editor-tags-multiselect" messages={{
      placeholder: en ? "Choose tags…" : "Pilih tag…",
      search: en ? "Search tags…" : "Cari tag…",
      clear: en ? "Clear search" : "Hapus pencarian",
      loading: en ? "Loading tags…" : "Memuat tag…",
      empty: en ? "No matching tags." : "Tidak ada tag yang cocok.",
      error: en ? "Could not load tags." : "Tag gagal dimuat.",
      create: name => en ? `Create tag “${name}”` : `Buat tag “${name}”`,
      remove: name => en ? `Remove tag ${name}` : `Hapus tag ${name}`,
    }} />;
}

export function SettingsSidebar({ draft, saved, date, onDate, onChange, editable, canUpload, onCoverUpload, any, categories, series, authors, translation, canManage, siteBase, onPermalinkClick }: Props) {
  const [copied, setCopied] = useState("");
  const [copyError, setCopyError] = useState("");
  const [availability, setAvailability] = useState<{ value: string; result: string }>();
  const id = saved?.id;
  const permalink = draft.permalink;
  const validPermalink = slug.safeParse(permalink).success;
  const liveUrl = permalink ? new URL(bloggerArticlePath(encodeURIComponent(permalink)), siteBase).href : undefined;
  const categoryOptions = draft.categoryId && !categories.some(({ id }) => id === draft.categoryId)
    ? [...categories, { id: draft.categoryId, label: "Uncategorized" }] : categories;
  useEffect(() => {
    if (!permalink || !editable) return;
    let active = true;
    const timer = setTimeout(() => {
      verifyPermalink(permalink, id).then((result) => { if (active) setAvailability({ value: permalink, result }); }, () => {});
    }, 300);
    return () => { active = false; clearTimeout(timer); };
  }, [id, permalink, editable]);

  const automatic = draft.permalinkMode === "automatic";
  const result = availability?.value === permalink ? {
    available: "Permalink tersedia.",
    used: automatic ? "Slug unik akan dibuat saat artikel disimpan." : "Permalink sudah digunakan.",
    invalid: "Gunakan huruf kecil, angka, dan tanda hubung.",
  }[availability.result] : undefined;
  return <aside data-tour="editor-settings" aria-label="Pengaturan artikel">
    <Card className="h-full p-4 sm:p-5">
      <h2 className="mb-4 font-display text-xl font-bold">Post Settings</h2>
      <fieldset className="mb-5 min-w-0 space-y-3">
          <legend className="mb-2 font-semibold">Permalink</legend>
          {validPermalink && liveUrl ? <div className="flex items-center gap-2"><a href={liveUrl} target="_blank" rel="noopener noreferrer" onClick={onPermalinkClick}
            className="min-w-0 flex-1 break-all rounded-lg border border-rule p-2 text-sm text-accent underline">
            {liveUrl}
          </a>
            <ToolbarControl label="Salin URL" active={copied === liveUrl} variant="outline" onClick={async () => {
              try { await navigator.clipboard.writeText(liveUrl); setCopied(liveUrl); setCopyError(""); }
              catch { setCopyError("URL tidak dapat disalin. Pilih dan salin tautan secara manual."); }
            }}><ToolbarIcon name={copied === liveUrl ? "check" : "copy"} /></ToolbarControl>
          </div> : <p className="break-all rounded-lg border border-rule p-2 text-sm text-muted">
            {liveUrl ?? "Isi judul artikel untuk melihat tautan."}
          </p>}
          <label className="flex items-center gap-2 text-sm"><input type="radio" name="permalink-mode"
            disabled={!editable} checked={automatic} onChange={() => onChange({ permalinkMode: "automatic", permalink: draft.title.trim() ? automaticPermalink(draft.title) : "" })} />
            Automatic Permalink
          </label>
          <label className="flex items-center gap-2 text-sm"><input type="radio" name="permalink-mode"
            disabled={!editable} checked={!automatic} onChange={() => onChange({ permalinkMode: "custom" })} />
            Custom Permalink
          </label>
          {!automatic && <label className="grid min-w-0 gap-2 text-sm">Slug kustom<input className={settingsField} maxLength={80}
            readOnly={!editable} value={permalink} placeholder="judul-artikel" onChange={(e) => onChange({ permalink: e.target.value })} /></label>}
          {copied && copied === liveUrl && <p role="status" className="sr-only">URL disalin</p>}
          {copyError && <p role="alert" className="text-xs text-[var(--color-danger)]">{copyError}</p>}
          {result && <p className={`mt-1 text-xs ${automatic || availability?.result === "available" ? "text-muted" : "text-[var(--color-danger)]"}`}>{result}</p>}
        </fieldset>
      <fieldset disabled={!editable} className="space-y-5">
        <div className="space-y-2"><CategoryCombobox value={draft.categoryId} options={categoryOptions} onChange={(categoryId) => onChange({ categoryId })} />
        <p className="text-xs text-muted">Opsional (otomatis masuk ke Uncategorized jika kosong). {canManage && <Link href="/admin/taxonomy" className="text-accent underline">Kelola kategori</Link>}</p></div>
        <Tags disabled={!editable} values={draft.tags} onChange={(tags) => onChange({ tags })} />
        <SelectOption surface label="Seri" value={draft.seriesId} list={series}
          onChange={(seriesId) => onChange({ seriesId, seriesOrder: seriesId ? draft.seriesOrder : null })} />
        {draft.seriesId && <label className="grid min-w-0 gap-2">Urutan seri<input className={settingsField} type="number" min={1} max={32767}
          value={draft.seriesOrder ?? ""} onChange={(e) => onChange({ seriesOrder: Number(e.target.value) || null })} /></label>}
        <PublicationPicker value={date} onChange={onDate} />
        <label className="grid min-w-0 gap-2">Bahasa<SingleSelect variant="surface" className="flex min-w-0" value={draft.language}
          onValueChange={nextValue => onChange({ language: nextValue as Draft["language"] })}>
          <option value="id">Indonesia</option><option value="en">English</option>
        </SingleSelect></label>
        {saved && translation && <p>Terjemahan <Link href={`/admin/posts/${translation.id}`} className="text-accent underline">{translation.label}</Link></p>}
        <CoverManager id={draft.coverMediaId} alt={draft.coverAlt} editable={editable} canUpload={canUpload}
          onChange={onChange} onUploadState={onCoverUpload} />
        <div className="space-y-3 border-t border-rule pt-3">
          <label className="grid min-w-0 gap-2">Judul SEO<input className={settingsField} maxLength={255} value={draft.seoTitle ?? ""}
            onChange={(e) => onChange({ seoTitle: e.target.value || null })} /></label>
          <label className="grid min-w-0 gap-2">Deskripsi meta<textarea className={field} maxLength={320} value={draft.metaDescription ?? ""}
            onChange={(e) => onChange({ metaDescription: e.target.value || null })} /></label>
          <p className="text-xs text-muted">{draft.metaDescription?.length ?? 0} karakter · ideal 120–160</p>
          <label className="grid min-w-0 gap-2">URL kanonis<input className={settingsField} type="url" maxLength={2048} value={draft.canonicalUrl ?? ""}
            onChange={(e) => onChange({ canonicalUrl: e.target.value || null })} /></label>
          <label className="flex gap-2"><input type="checkbox" checked={draft.noindex}
            onChange={(e) => onChange({ noindex: e.target.checked })} /> Jangan indeks (noindex)</label>
        </div>
        <label className="grid min-w-0 gap-2">Komentar<SingleSelect variant="surface" className="flex min-w-0" value={draft.commentMode}
          onValueChange={nextValue => onChange({ commentMode: nextValue as Draft["commentMode"] })}>
          <option value="allow">Izinkan komentar</option><option value="disallow_show">Tutup dan tampilkan yang ada</option>
          <option value="disallow_hide">Tutup dan sembunyikan yang ada</option>
        </SingleSelect></label>
        {any && saved && <SelectOption label="Penulis" value={draft.authorId ?? saved.authorId} list={authors}
          onChange={(authorId) => onChange({ authorId: authorId ?? undefined })} />}
        <label className="flex gap-2"><input type="checkbox" checked={draft.isFeatured}
          onChange={(e) => onChange({ isFeatured: e.target.checked })} /> Sematkan sebagai Featured</label>
      </fieldset>
    </Card>
  </aside>;
}
