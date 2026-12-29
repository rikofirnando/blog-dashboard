"use client";

import { ArchiveRestore, Inbox, LayoutGrid, Megaphone, Pencil, Power, PowerOff, RotateCw, Trash2 } from "lucide-react";

import { SingleSelect } from "@/components/ui/single-select";
import { useDashboardEnglish } from "../language";
import { LoadState, toast } from "../ui/feedback";
import { Action } from "../ui/controls";
import { Dropzone } from "../ui/dropzone";
import { SegmentedTabs, TabPanel } from "../ui/animated-tabs";
import { CollectionTable } from "../ui/list";
import { MetricCard } from "../ui/summary";
import { BannerPerformance } from "./performance";
import { bannerPerformanceRows, summarizePerformance } from "./performance-data";
import Image from "next/image";

import { SubmissionInbox, type InboxRow } from "../submission-inbox";
import { bannerSlots, readAdPositions } from "@/lib/public-submissions";
import { useEffect, useOptimistic, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { creativeSize, adImage, defaultSize, placements, sizes, adDevices, adSlots, adStatus, adTargets, type AdBanner, type AdSettings, type AdStats } from "@/lib/ads-input";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { Card } from "@/components/ui/surface";
import { ApiError, dateLabel, field, request } from "../client";
import { useConfirmDelete } from "../confirm-delete";
import { BulkActionBar, bulkButtonClass, bulkDangerButtonClass, compactRowActionClass, dangerRowActionClass, RowAction, SelectAll, TableHeading } from "../data-controls";
import { StatusBadge } from "../status-badge";
import { uploadAsset, type MediaAsset } from "../media/upload";

type Banner = AdBanner;
type Category = { id: string; name: string };
const bannerToolbarButton = bulkButtonClass + " rounded-lg";
const bannerDangerButton = bulkDangerButtonClass + " rounded-lg";
const statusLabels = { draft: "Draft", active: "Aktif", scheduled: "Terjadwal", expired: "Kedaluwarsa", disabled: "Nonaktif" } as const;
const statusTones = { draft: "gray", active: "green", scheduled: "amber", expired: "red", disabled: "gray" } as const;

function wibParts(instant?: string) {
  if (!instant) return { date: "", time: "" };
  const local = new Date(Date.parse(instant) + 7 * 60 * 60_000).toISOString();
  return { date: local.slice(0, 10), time: local.slice(11, 16) };
}

function wibValue(form: FormData, name: string) {
  const date = form.get(name + "Date");
  const time = form.get(name + "Time");
  return date && time ? new Date(`${date}T${time}:00+07:00`).toISOString() : undefined;
}
const positions = Object.entries(adSlots) as [Banner["position"], string][];

function BannerForm({ banner, previews, categories, canUpload, busy, save }: {
  banner: Partial<Banner>; previews: Record<string, string | undefined>; categories: Category[]; canUpload: boolean; busy: boolean; save: (data: object) => Promise<void>;
}) {
  const [target, setTarget] = useState(banner.target ?? "article");
  const [explicitEnd, setExplicitEnd] = useState(!!banner.endAt);
  const start = wibParts(banner.startAt);
  const end = wibParts(banner.endAt ?? banner.expiresAt);
  const [position, setPosition] = useState(banner.position ?? "top");
  const [selectedUrl, setSelectedUrl] = useState<string>();
  const [mediaId, setMediaId] = useState(banner.mediaId ?? "");
  const [kind, setKind] = useState(banner.kind ?? "image");
  const [imageUrl, setImageUrl] = useState(banner.imageUrl ?? "");
  const [mobileImageUrl, setMobileImageUrl] = useState(banner.mobileImageUrl ?? "");
  const [preset, setPreset] = useState(banner.preset);
  const [mobilePreset, setMobilePreset] = useState(banner.mobilePreset);
  const [maxWidth, setMaxWidth] = useState(banner.maxWidth);
  const [maxHeight, setMaxHeight] = useState(banner.maxHeight);
  const [fit, setFit] = useState(banner.fit ?? "contain");
  const [mobile, setMobile] = useState(false);
  const [promo, setPromo] = useState({ headline: banner.headline ?? "", description: banner.description ?? "", cta: banner.cta ?? "" });
  const [assets, setAssets] = useState<MediaAsset[]>([]);
  const preview = adImage.safeParse((mobile && mobileImageUrl) || imageUrl || assets.find(asset => asset.id === mediaId)?.url || selectedUrl || previews[mediaId]).data;
  const size = creativeSize(position, mobile, { preset, mobilePreset, maxWidth, maxHeight });
  const custom = preset === "custom" || mobilePreset === "custom";
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [more, setMore] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    let live = true;
    const params = new URLSearchParams({ kind: "image", limit: "25", page: String(page), q: query });
    request<MediaAsset[]>("/api/admin/media?" + params).then((rows) => {
      if (live) { setAssets(rows.filter((row) => row.status === "ready" && row.url)); setMore(rows.length === 25); }
    }, () => { if (live) setMessage("Pustaka Media belum dapat dimuat."); });
    return () => { live = false; };
  }, [query, page]);

  return <form className="space-y-3" onSubmit={(event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (Boolean(form.get("startDate")) !== Boolean(form.get("startTime"))) {
      setMessage("Isi tanggal dan jam mulai secara bersamaan.");
      return;
    }
    if (!["desktop", "tablet", "mobile"].some(key => form.has(key))) return setMessage("Pilih minimal satu perangkat.");
    if (kind === "image" && imageUrl && !imageUrl.startsWith("/") && (target === "archive" || target === "all")) {
      return setMessage("Untuk arsip atau semua halaman, pilih gambar lokal dari Pustaka Media.");
    }
    if (kind === "image" && [imageUrl, mobileImageUrl].some(url => url && !adImage.safeParse(url).success)) {
      return setMessage("Gunakan URL gambar HTTP(S) atau jalur /uploads/ yang valid.");
    }
    setMessage("");
    void save({ action: "save", id: banner.id, restart: form.has("restart"), banner: {
      name: form.get("name"), url: form.get("url"), position, placement: placements[position], kind,
      ...(kind === "image" ? { mediaId: imageUrl ? undefined : mediaId, imageUrl: imageUrl || undefined,
        mobileImageUrl: mobileImageUrl || undefined, alt: form.get("alt") } : promo),
      preset: preset ?? defaultSize(position, false), mobilePreset: mobilePreset ?? defaultSize(position, true),
      maxWidth, maxHeight, fit, enabled: form.get("status") === "active", draft: form.get("status") === "draft",
      startAt: wibValue(form, "start"), endAt: explicitEnd ? wibValue(form, "end") : undefined,
      target, categoryIds: target === "category" ? form.getAll("categories") : [],
      devices: { desktop: form.has("desktop"), tablet: form.has("tablet"), mobile: form.has("mobile") },
      priority: Number(form.get("priority")), sponsor: form.has("sponsor"), fallback: form.has("fallback"),
      maxViews: Number(form.get("maxViews")), maxClicks: Number(form.get("maxClicks")),
      duration: explicitEnd ? banner.duration ?? { days: 1, hours: 0, minutes: 0 } :
        { days: Number(form.get("days")), hours: Number(form.get("hours")), minutes: Number(form.get("minutes")) },
    } });
  }}>
    <label className="block">Nama kampanye / pengiklan<input className={field} name="name" defaultValue={banner.name} required maxLength={120} /></label>
    <label className="block">URL tujuan {kind === "image" && "(opsional)"}<input required={kind === "promo"} type="url" className={field} name="url" defaultValue={banner.url} maxLength={2048} /></label>
    <label className="block">Posisi<SingleSelect className="mt-1 block min-w-0" value={position} onValueChange={nextValue => { setPosition(nextValue as Banner["position"]); setPreset(undefined); setMobilePreset(undefined); }}>
      {positions.map(([id, label]) => <option value={id} key={id}>{label}</option>)}
    </SingleSelect></label>
    <p className="text-sm text-muted">{placements[position]} · {bannerSlots[position].join(" · ")}</p>
    <label className="block">Jenis iklan<SingleSelect data-testid="ads-kind-select" className="mt-1 block min-w-0" value={kind} onValueChange={nextValue => setKind(nextValue as Banner["kind"])}>
      <option value="image">Banner gambar</option><option value="promo">Kartu sponsor / promosi</option>
    </SingleSelect></label>
    {kind === "promo" ? <div className="grid gap-2">
      {([["headline", "Judul", 70], ["description", "Deskripsi", 160], ["cta", "Teks tombol", 32]] as const).map(([key, label, max]) =>
        <label key={key}>{label}<input data-testid={`ads-${key}-input`} className={field} required maxLength={max} value={promo[key]}
          onChange={event => setPromo({ ...promo, [key]: event.target.value })} /></label>)}
    </div> : <>
    <label className="block">URL gambar atau pilih dari pustaka<input data-testid="ads-image-input" className={field} maxLength={2048} value={imageUrl} onChange={e => setImageUrl(e.target.value.trim())} /></label>
    <label className="block">URL gambar ponsel dan tablet (opsional)<input data-testid="ads-mobile-image-input" className={field} maxLength={2048} value={mobileImageUrl} onChange={e => setMobileImageUrl(e.target.value.trim())} /></label>
    <label className="block">Teks alternatif<input data-testid="ads-alt-input" className={field} name="alt" maxLength={200} defaultValue={banner.alt || banner.name} placeholder="Nama kampanye jika kosong" /></label>
    <label className="block">Cari gambar di Pustaka Media<input type="search" className={field} maxLength={100} value={query}
      onChange={(event) => { setQuery(event.target.value); setPage(1); }} /></label>
    <label className="block">Gambar banner<SingleSelect className="mt-1 block min-w-0" required={!imageUrl} value={imageUrl ? "" : mediaId}
      searchable onValueChange={nextValue => { setMediaId(nextValue); setSelectedUrl(assets.find(asset => asset.id === nextValue)?.url); setImageUrl(""); }}>
      <option value="">Pilih gambar</option>
      {mediaId && !assets.some(({ id }) => id === mediaId) && <option value={mediaId}>Gambar terpilih</option>}
      {assets.map((asset) => <option value={asset.id} key={asset.id}>{asset.originalName ?? "Gambar"} · {asset.width} × {asset.height}</option>)}
    </SingleSelect></label>
    {(page > 1 || more) && <div className="flex gap-2">
      <Button variant="outline" disabled={page === 1} onClick={() => setPage(page - 1)}>Sebelumnya</Button>
      <Button variant="outline" disabled={!more} onClick={() => setPage(page + 1)}>Berikutnya</Button>
    </div>}
    {canUpload && <Dropzone testId="ads-banner-upload" single disabled={busy || uploading}
      accept="image/*,.heic,.heif" maxBytes={20_000_000}
      upload={async (file, progress) => {
        setUploading(true);
        setMessage("");
        try {
          const asset = await uploadAsset(file, progress);
          if (asset.kind !== "image" || !asset.url) throw new Error("Pilih berkas gambar.");
          setAssets(current => [asset, ...current.filter(({ id }) => id !== asset.id)]);
          setMediaId(asset.id);
          setSelectedUrl(asset.url);
          setImageUrl("");
        } finally { setUploading(false); }
      }} />}
    <label className="block">Mode gambar<SingleSelect data-testid="ads-fit-select" className="mt-1 block min-w-0" value={fit} onValueChange={nextValue => setFit(nextValue as Banner["fit"])}>
      <option value="contain">Utuh (contain)</option><option value="cover">Penuhi bingkai (cover)</option>
    </SingleSelect></label>
    </>}
    <fieldset className="grid min-w-0 gap-3 sm:grid-cols-2 [&_input]:min-w-0">
      <legend className="font-semibold">Ukuran kreatif</legend>
      {[false, true].map(small => <label key={String(small)}>{small ? "Ponsel dan tablet" : "Desktop"}
        <SingleSelect data-testid={small ? "ads-mobile-size-select" : "ads-desktop-size-select"} className="mt-1 block min-w-0"
          value={(small ? mobilePreset : preset) ?? defaultSize(position, small)}
          onValueChange={nextValue => (small ? setMobilePreset : setPreset)(nextValue as Banner["preset"])}>
          {sizes.map(value => <option key={value} value={value}>{value === "auto" ? "Responsif / Auto" : value === "custom" ? "Kustom" : value.replace("x", " × ")}</option>)}
        </SingleSelect></label>)}
      <label>Lebar maks. (px)<input data-testid="ads-width-input" className={field} type="number" min={120} max={1200} required={custom}
        value={maxWidth ?? ""} onChange={e => setMaxWidth(e.target.value ? Number(e.target.value) : undefined)} /></label>
      <label>Tinggi maks. (px)<input data-testid="ads-height-input" className={field} type="number" min={50} max={900} required={custom}
        value={maxHeight ?? ""} onChange={e => setMaxHeight(e.target.value ? Number(e.target.value) : undefined)} /></label>
    </fieldset>
    <p className="text-xs text-muted">Ukuran kustom berlaku pada perangkat yang memilih Kustom. Jika kedua perangkat memakai preset biasa, batas ukuran berlaku untuk keduanya.</p>
    <section data-testid="ads-creative-preview" className="space-y-2 rounded-lg border border-rule p-3">
      <label className="flex flex-wrap items-center gap-2 text-sm"><input type="checkbox" checked={mobile} onChange={e => setMobile(e.target.checked)} />
        Pratinjau ponsel · {adSlots[position]} · {size.width} × {size.height} px</label>
      {["light", "dark"].map(theme => <div key={theme} data-theme={theme} className="rounded-lg bg-paper p-2 text-ink">
        <span className="text-xs">{theme === "light" ? "Terang" : "Gelap"}</span>
        <div className="relative mx-auto grid w-full place-items-center overflow-hidden rounded-lg border border-rule bg-card text-center text-sm"
          style={{ maxWidth: position === "right" && !mobile ? Math.min(300, size.width) : size.width, aspectRatio: size.width + "/" + size.height, minHeight: kind === "promo" ? "9rem" : undefined }}>
          {kind === "promo" ? <div className="grid gap-1 p-3 [overflow-wrap:anywhere]"><strong>{promo.headline}</strong>{promo.description}<b className="text-accent">{promo.cta}</b></div>
            : preview ? <Image unoptimized fill src={preview} alt="" style={{ objectFit: fit }} /> : <span>Pilih gambar</span>}
        </div>
      </div>)}
    </section>
    {message && <p role="alert" className="text-[var(--color-danger)]">{message}</p>}
    <fieldset className="grid min-w-0 gap-2 sm:grid-cols-2 [&_input]:min-w-0">
      <legend className="font-semibold">Tanggal & Waktu Mulai WIB</legend>
      <label>Tanggal Mulai<input className={field} name="startDate" type="date" defaultValue={start.date} /></label>
      <label>Jam Mulai (WIB)<input className={field} name="startTime" type="time" defaultValue={start.time} /></label>
      <p className="text-xs text-muted sm:col-span-2">Kosongkan untuk mulai saat banner pertama kali disimpan.</p>
    </fieldset>
    <label className="block">Jadwal berakhir<SingleSelect className="mt-1 block min-w-0" value={explicitEnd ? "end" : "duration"}
      onValueChange={nextValue => setExplicitEnd(nextValue === "end")}>
      <option value="duration">Durasi Tayang</option><option value="end">Tanggal & Waktu Berakhir</option>
    </SingleSelect></label>
    {explicitEnd ? <fieldset className="grid min-w-0 gap-2 sm:grid-cols-2 [&_input]:min-w-0"><legend className="font-semibold">Tanggal & Waktu Berakhir WIB</legend>
      <label>Tanggal Berakhir<input className={field} name="endDate" type="date" required defaultValue={end.date} /></label>
      <label>Jam Berakhir (WIB)<input className={field} name="endTime" type="time" required defaultValue={end.time} /></label>
    </fieldset> : <fieldset className="grid grid-cols-3 gap-2"><legend className="font-semibold">Durasi Tayang</legend>
      {([["days", "Hari", 365], ["hours", "Jam", 23], ["minutes", "Menit", 59]] as const).map(([key, label, max]) =>
        <label key={key}>{label}<input className={field} name={key} type="number" required min={0} max={max}
          defaultValue={banner.duration?.[key] ?? (key === "days" ? 1 : 0)} /></label>)}
    </fieldset>}
    <div className="grid min-w-0 gap-3 sm:grid-cols-2 [&_input]:min-w-0">
      <label>Target halaman<SingleSelect className="mt-1 block min-w-0" value={target} onValueChange={nextValue => setTarget(nextValue as Banner["target"])}>
        {Object.entries(adTargets).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
      </SingleSelect></label>
      <label>Prioritas Urutan Slide<input className={field} name="priority" type="number" min={1} max={9999} required defaultValue={banner.priority ?? 1} /></label>
    </div>
    {target === "category" && <label className="block">Kategori artikel
      <select className={field} name="categories" multiple required size={4} defaultValue={banner.categoryIds ?? []}>
        {categories.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
      </select>
    </label>}
    <fieldset className="flex flex-wrap gap-4"><legend className="mb-2 font-semibold">Target perangkat</legend>
      {(Object.keys(adDevices) as (keyof typeof adDevices)[]).map((id) => <label key={position + id} className="flex items-center gap-2">
        <input className="accent-accent" type="checkbox" name={id} defaultChecked={banner.position === position && banner.devices ? banner.devices[id] : id === "desktop" || position !== "right"} />{adDevices[id]}
      </label>)}
    </fieldset>
    {position === "right" && <p className="text-xs text-muted">Sidebar tampil mulai 1280 px. Di bawah 1024 px, iklan muncul di akhir halaman jika perangkat dipilih.</p>}
    <div className="grid min-w-0 gap-2 sm:grid-cols-2 [&_input]:min-w-0">
      <label>Maksimal tayangan<input className={field} name="maxViews" type="number" min={0} max={1_000_000_000} defaultValue={banner.maxViews ?? 0} required /></label>
      <label>Maksimal klik<input className={field} name="maxClicks" type="number" min={0} max={1_000_000_000} defaultValue={banner.maxClicks ?? 0} required /></label>
      <p className="text-xs text-muted sm:col-span-2">Isi 0 untuk penayangan tanpa batas.</p>
    </div>
    <label className="flex items-center gap-2"><input type="checkbox" name="fallback" defaultChecked={banner.fallback} />Banner fallback saat slot kosong</label>
    <label className="flex items-center gap-2"><input className="accent-accent" type="checkbox" name="sponsor" defaultChecked={banner.sponsor} />Gunakan label Sponsor pada halaman selain artikel</label>
    <label className="block">Status<SingleSelect data-testid="ads-status-select" name="status" className="mt-1 block min-w-0" defaultValue={banner.draft ? "draft" : banner.enabled === false ? "disabled" : "active"}>
      <option value="active">Aktif</option><option value="disabled">Nonaktif</option><option value="draft">Draft</option>
    </SingleSelect></label>
    {banner.id && !explicitEnd && !banner.startAt && <label className="flex items-center gap-2"><input type="checkbox" name="restart" />Mulai ulang durasi dari sekarang</label>}
    <Action type="submit" loading={busy || uploading}>Simpan banner</Action>
  </form>;
}

export function AdsPanel({ initial: ads, trash, revision, canUpload, serverNow, stats, categories, previews, requests, view, requestPage, focus }: {
  revision: string; trash: (Banner & { deletedAt: string })[]; initial: AdSettings; canUpload: boolean; serverNow: number; stats: AdStats; categories: Category[]; previews: Record<string, string | undefined>; requests: Parameters<typeof SubmissionInbox>[0]["inbox"]; view: "banner" | "requests" | "slots"; requestPage: number; focus?: string;
}) {
  const router = useRouter();
  const { confirmDelete, confirmation } = useConfirmDelete();
  const en = useDashboardEnglish();
  const [refreshing, startRefresh] = useTransition();
  const refresh = () => startRefresh(() => router.refresh());
  const [showTrash, setShowTrash] = useState(false);
  const [selected, select] = useState<string[]>([]);
  const [trashPage, setTrashPage] = useState(1);
  const pages = Math.max(1, Math.ceil(trash.length / 100));
  const page = Math.min(trashPage, pages);
  const rows = showTrash ? trash.slice((page - 1) * 100, page * 100) : ads.banners;
  const performanceRows = bannerPerformanceRows(ads.banners, stats);
  const tableRows = showTrash ? bannerPerformanceRows(rows, stats) : performanceRows;
  const chosen = rows.filter(row => selected.includes(row.id)).map(row => row.id);
  const [now, setNow] = useState(serverNow);
  const [editing, setEditing] = useState<Partial<Banner>>();
  const [saving, setBusy] = useState(false);
  const [changingStatus, setChangingStatus] = useOptimistic<{ id: string; enabled: boolean } | null>(null);
  const [statusPending, startStatusChange] = useTransition();
  const busy = refreshing || saving || statusPending;
  const [feedback, setFeedback] = useState("");

  useEffect(() => {
    const changes = ads.banners.flatMap(({ startsAt, expiresAt }) => [startsAt ? Date.parse(startsAt) : 0, Date.parse(expiresAt)])
      .filter((date) => date > now);
    if (!changes.length) return;
    const wait = Math.min(2_147_483_647, Math.max(0, Math.min(...changes) - Date.now()));
    const timer = setTimeout(() => setNow(Date.now()), wait);
    return () => clearTimeout(timer);
  }, [ads.banners, now]);

  async function save(data: object, close = false, success?: string) {
    setBusy(true);
    setFeedback("");
    try {
      await request("/api/admin/ads", "PATCH", data);
      setNow(Date.now());
      toast({ message: success ?? (en ? "Changes saved." : "Perubahan disimpan.") });
      if (close) setEditing(undefined);
      select([]);
      refresh();
    } catch (error) {
      const messages: Record<string, string> = {
        TRASH_CHANGED: en ? "Trash has changed. Refresh the list before emptying it." : "Isi Tong Sampah berubah. Segarkan daftar sebelum mengosongkannya.",
        AD_NOT_FOUND: en ? "Banner is no longer in this list. Refresh and try again." : "Banner tidak lagi ada dalam daftar ini. Segarkan dan coba lagi.",
        AD_LIMIT: en ? "The main list can hold up to 100 banners." : "Daftar utama dapat memuat maksimal 100 banner.",
        AD_IMAGE: en ? "Image is not ready. Select an available image." : "Gambar belum tersedia. Pilih gambar yang siap digunakan.",
        AD_CATEGORY: en ? "Category is unavailable. Select another category." : "Kategori tidak tersedia. Pilih kembali kategori.",
        AD_DATES: en ? "End time must be after start time." : "Waktu berakhir harus setelah waktu mulai.",
      };
      const message = (error instanceof ApiError && messages[error.code]) || (en
        ? "Changes could not be saved. Refresh and check the banner settings."
        : "Perubahan belum dapat disimpan. Segarkan dan periksa pengaturan banner.");
      setFeedback(message);
      toast({ message, error: true });
    } finally { setBusy(false); }
  }

  function toggleBanner(banner: Banner) {
    const enabled = banner.draft || !banner.enabled;
    const status = enabled ? "active" : "disabled";
    const label = en ? (enabled ? "Active" : "Disabled") : statusLabels[status];
    startStatusChange(async () => {
      setChangingStatus({ id: banner.id, enabled });
      await save({ action: "status", id: banner.id, status }, false,
        en ? `Banner status saved: ${label}.` : `Status banner disimpan: ${label}.`);
    });
  }

  function purge(ids: string[]) {
    confirmDelete({ description: en ? `Permanently delete ${ids.length} banners and their statistics? This cannot be undone.` : `Hapus permanen ${ids.length} banner beserta statistiknya? Tindakan ini tidak dapat dibatalkan.`,
      onConfirm: () => void save({ action: "purge", ids, confirmation: true }) });
  }

  const active = ads.banners.filter((banner) => adStatus(ads, banner, now, stats[banner.id]) === "active").length;
  const totals = summarizePerformance(performanceRows);
  const percentage = (ctr: number) => ctr.toLocaleString("id-ID", { style: "percent", maximumFractionDigits: 2 });

  const requestParams = new URLSearchParams({ tab: "requests" });
  if (requestPage > 1) requestParams.set("page", String(requestPage));
  if (focus) requestParams.set("focus", focus);

  return <div className="space-y-4">
    {confirmation}
    <SegmentedTabs data-tour="ads-tabs" group="ads-view" label={en ? "Advertising" : "Iklan"} value={view} items={([
      { id: "banner", label: "Banner", icon: Megaphone }, { id: "requests", icon: Inbox, label: en ? "Requests" : "Pengajuan", count: requests.newCount },
      { id: "slots", icon: LayoutGrid, label: en ? "Slot settings" : "Pengaturan slot" },
    ] as const).map(item => ({ ...item, href: item.id === "requests" ? `/admin/ads?${requestParams}` : `/admin/ads?tab=${item.id}`, prefetch: false }))} />
    <TabPanel group="ads-view" value={view}>
    {view === "requests" && <SubmissionInbox key={focus} inbox={requests} page={requestPage} ad focus={focus} onBanner={(entry: InboxRow) => {
      setFeedback("");
      setEditing({ name: entry.name, position: readAdPositions(entry.positions, entry.category)[0] });
    }} />}
    {feedback && !editing && <p role="alert" className="text-ui-danger">{feedback}</p>}
    <div hidden={view !== "slots"}>
      <form className="space-y-3" onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        void save({ action: "settings", preferences: {
          enabled: form.has("enabled"), slots: Object.fromEntries(positions.map(([id]) => [id, form.has(id)])),
          empty: Object.fromEntries(positions.map(([id]) => [id, form.has("empty-" + id)])),
          minParagraphs: Number(form.get("minimum")), afterParagraph: Number(form.get("after")) || undefined,
          interval: Number(form.get("interval")), closeClicks: Number(form.get("closeClicks")), rotation: form.get("rotation"),
          transition: form.get("transition"), pauseOnHover: form.has("pauseOnHover"),
          closeDelay: Number(form.get("closeDelay")), frequencyCap: Number(form.get("frequencyCap")),
        } });
      }}>
        <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
          <Card className="self-start space-y-3">
            <h2 className="text-lg font-semibold">Letak slot di artikel</h2>
            <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-2 rounded-control bg-ui-surface-2 p-3">
              {(["top", "right", "middle", "bottom"] as const).map(id => <Action key={id} variant="secondary"
                className={id === "right" ? "col-start-2 row-span-3 row-start-1" : "col-start-1"}
                onClick={event => event.currentTarget.form?.querySelector<HTMLInputElement>("#ads-slot-" + id)?.focus()}>
                {adSlots[id]}
              </Action>)}
            </div>
          </Card>
          <div className="grid min-w-0 gap-3">
          <Card className="space-y-4">
            <h2 className="flex items-center gap-2 border-b border-rule pb-3 font-display text-lg font-bold"><Icon name="settings" />Pengaturan Slot Artikel</h2>
            <label className="flex items-center gap-2 font-semibold"><input type="checkbox" name="enabled" defaultChecked={ads.enabled} />Tampilkan semua iklan</label>
            <fieldset className="flex flex-wrap gap-4"><legend className="mb-2">Posisi yang ditampilkan</legend>
              {positions.map(([id, label]) => <label className="flex items-center gap-2" key={id}>
                <input type="checkbox" id={"ads-slot-" + id} name={id} defaultChecked={ads.slots[id]} />{label}
              </label>)}
            </fieldset>
            <fieldset className="flex flex-wrap gap-3" data-testid="ads-vacancy-settings">
              <legend className="mb-2">Tampilkan “Ruang Iklan Tersedia” jika kosong</legend>
              {positions.map(([id, label]) => <label key={id}><input type="checkbox" name={"empty-" + id} defaultChecked={ads.empty[id]} /> {label}</label>)}
            </fieldset>
            <div className="grid min-w-0 gap-2 sm:grid-cols-2 [&_input]:min-w-0">
              <label>Setelah paragraf ke-<input data-testid="ads-after-input" className={field} name="after" type="number" min={1} max={10000}
                defaultValue={ads.afterParagraph} placeholder="Otomatis (50%)" /></label>
              <label>Minimal paragraf<input data-testid="ads-minimum-input" className={field} name="minimum" type="number" min={4} max={10000} required defaultValue={ads.minParagraphs} /></label>
            </div>
            <label className="block">Batas tampil per sesi pembaca<input className={field} name="frequencyCap" type="number" min={0} max={100}
              defaultValue={ads.frequencyCap} required /><span className="mt-1 block text-xs text-muted">0 = tanpa batas per sesi.</span></label>
            <div className="grid min-w-0 gap-3 sm:grid-cols-2 [&_input]:min-w-0">
              <label>Jumlah klik × untuk menutup iklan<input className={field} name="closeClicks" type="number" min={1} max={20} defaultValue={ads.closeClicks} required /></label>
              <label>Jeda minimum antar-klik (detik)<input className={field} name="closeDelay" type="number" min={0} max={60} defaultValue={ads.closeDelay} required /></label>
            </div>
            <p className="text-sm text-muted">Satu klik lebih nyaman bagi pembaca.</p>
          </Card>
          <Card className="space-y-4">
            <h2 className="flex items-center gap-2 border-b border-rule pb-3 font-display text-lg font-bold"><Icon name="play" />Slideshow</h2>
            <label className="block">Interval slideshow (detik)<input className={field} name="interval" type="number" min={1} max={300} defaultValue={ads.interval} required /></label>
            <label className="block">Mode rotasi slot<SingleSelect className="mt-1 block min-w-0" name="rotation" defaultValue={ads.rotation}>
              <option value="priority">Prioritas Urutan</option><option value="random">Acak</option><option value="ctr">CTR Tertinggi</option>
            </SingleSelect></label>
            <label className="block">Efek transisi slideshow<SingleSelect className="mt-1 block min-w-0" name="transition" defaultValue={ads.transition}>
              <option value="fade">Fade Halus</option><option value="slide">Geser Horizontal</option><option value="none">Tanpa Efek</option>
            </SingleSelect></label>
            <label className="flex items-center gap-2"><input type="checkbox" name="pauseOnHover" defaultChecked={ads.pauseOnHover} />Jeda slideshow saat kursor hover</label>
          </Card>
          </div>
        </div>
        <div className="flex justify-end"><Action type="submit" loading={saving} disabled={refreshing}><Icon name="save" />Simpan pengaturan</Action></div>
      </form>
    </div>
    <div hidden={view !== "banner"} className="space-y-4">
      {!showTrash && <>
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          {([
            ["Banner aktif", active, "Sedang tayang"], ["Tayangan", totals.views, "Semua banner"],
            ["Klik", totals.clicks, "Semua banner"], ["CTR", percentage(totals.ctr), totals.views < 100 ? "Data masih sedikit" : "Klik per tayangan"],
          ] as const).map(([label, value, context]) => <MetricCard key={label} label={label}
            value={value.toLocaleString(en ? "en-GB" : "id-ID")} context={context} />)}
        </div>
        <BannerPerformance rows={performanceRows} />
      </>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-xl font-semibold">{showTrash ? (en ? "Trash" : "Tong Sampah") : "Banner"}</h2>
        <div className="ml-auto flex flex-wrap justify-end gap-2">
          <Action className="h-10 rounded-lg" variant="secondary" loading={refreshing} disabled={busy} onClick={refresh}>
            <Icon name="refresh" />{en ? "Refresh statistics" : "Segarkan statistik"}
          </Action>
          <Action className="h-10 rounded-lg" disabled={busy} onClick={() => { setFeedback(""); setEditing({}); }}>
            <Icon name="plus" />{en ? "Add banner" : "Tambah banner"}
          </Action>
        </div>
      </div>
      <BulkActionBar data-tour="ads-bulk" testId="ads-banner-toolbar" busy={busy} count={chosen.length}
        countLabel={en ? (chosen.length === 1 ? "banner selected" : "banners selected") : "banner dipilih"} countTestId="ads-selection-status">
        {showTrash ? <>
          <Button data-testid="ads-restore-selected-button" disabled={busy || !chosen.length} onClick={() => void save({ action: "restore", ids: chosen })}>{en ? "Restore selected" : "Pulihkan terpilih"}</Button>
          <Button data-testid="ads-purge-selected-button" variant="destructive" disabled={busy || !chosen.length} onClick={() => purge(chosen)}>{en ? "Delete selected permanently" : "Hapus terpilih permanen"}</Button>
          <Button data-testid="ads-empty-trash-button" variant="destructive" disabled={busy || !trash.length} onClick={() => confirmDelete({ all: true,
            description: en ? `Permanently delete all ${trash.length} archived banners? This cannot be undone.` : `Hapus permanen seluruh ${trash.length} banner di Tong Sampah? Tindakan ini tidak dapat dibatalkan.`,
            onConfirm: () => void save({ action: "empty_trash", revision, confirmation: "HAPUS" }) })}>{en ? "Empty trash" : "Kosongkan tong sampah"}</Button>
        </> : <>
          <Button className={bannerToolbarButton} data-testid="ads-disable-selected-button" variant="outline" disabled={busy || !chosen.length}
            onClick={() => void save({ action: "disable", ids: chosen })}><PowerOff size={16} aria-hidden="true" />{en ? "Disable selected" : "Matikan terpilih"}</Button>
          <Button className={bannerToolbarButton} data-testid="ads-disable-all-button" variant="outline" disabled={busy || !active} onClick={() => confirmDelete({ title: en ? "Disable all banners?" : "Matikan semua banner?", label: en ? "Disable" : "Matikan",
            description: en ? "All currently active banners will stop serving." : "Semua banner yang sedang aktif akan dinonaktifkan.", onConfirm: () => void save({ action: "disable_all" }) })}>
            <Power size={16} aria-hidden="true" />{en ? "Disable all" : "Matikan semua"}</Button>
          <Button className={bannerDangerButton} data-testid="ads-trash-selected-button" variant="destructive" disabled={busy || !chosen.length} onClick={() => confirmDelete({
            description: en ? `Move ${chosen.length} selected banners to trash?` : `Pindahkan ${chosen.length} banner terpilih ke Tong Sampah?`, onConfirm: () => void save({ action: "trash", ids: chosen }) })}>
            <Trash2 size={16} aria-hidden="true" />{en ? "Delete selected" : "Hapus terpilih"}</Button>
          <Button className={bannerDangerButton} data-testid="ads-trash-all-button" variant="destructive" disabled={busy || !rows.length} onClick={() => confirmDelete({ all: true,
            description: en ? `Move all ${rows.length} banners to trash?` : `Pindahkan semua ${rows.length} banner ke Tong Sampah?`, onConfirm: () => void save({ action: "trash_all", confirmation: "HAPUS" }) })}>
            <Trash2 size={16} aria-hidden="true" />{en ? "Delete all" : "Hapus semua"}</Button>
          <span aria-hidden="true" className="mx-0.5 hidden h-5 w-px bg-rule sm:block" />
        </>}
        <Button className={bannerToolbarButton} variant="outline" data-testid="ads-trash-toggle" aria-pressed={showTrash} disabled={busy}
          onClick={() => { setShowTrash(!showTrash); setTrashPage(1); select([]); setFeedback(""); }}>
          <ArchiveRestore size={16} aria-hidden="true" />
          {showTrash ? (en ? "Back to banners" : "Kembali ke Banner") : `${en ? "Trash" : "Tong Sampah"} (${trash.length})`}
        </Button>
      </BulkActionBar>
      {showTrash && <p>{en ? "Restored banners return as disabled." : "Banner yang dipulihkan kembali dengan status Nonaktif."}</p>}
      <LoadState refreshing={refreshing}><CollectionTable label={showTrash ? "Tong Sampah" : "Banner iklan"}><thead><tr><th><SelectAll label={en ? "Select all banners on this page" : "Pilih semua banner di halaman ini"} checked={!!rows.length && chosen.length === rows.length} partial={!!chosen.length} disabled={busy || !rows.length}
        onChange={() => select(chosen.length === rows.length ? [] : rows.map(row => row.id))} /></th><TableHeading icon="person">Pengiklan</TableHeading><TableHeading icon="grid">Posisi</TableHeading>
        <TableHeading icon="calendar">{showTrash ? (en ? "Deleted (WIB)" : "Dihapus (WIB)") : "Mulai (WIB)"}</TableHeading><TableHeading icon="calendar">Berakhir (WIB)</TableHeading>
        <TableHeading icon="filter">Status</TableHeading><TableHeading icon="preview">Views</TableHeading>
        <TableHeading icon="link">Clicks</TableHeading><TableHeading icon="list">CTR %</TableHeading><TableHeading icon="options" className="min-w-[180px] text-right">{en ? "Actions" : "Aksi"}</TableHeading></tr></thead>
        <tbody>{tableRows.map(({ banner, views, clicks, ctr }) => {
          const isChanging = changingStatus?.id === banner.id;
          const current = isChanging ? { ...banner, enabled: changingStatus.enabled, draft: false } : banner;
          const enabled = current.enabled && !current.draft;
          const status = showTrash ? "disabled" : adStatus(ads, current, now, stats[banner.id]);
          const switchLabel = en ? `${enabled ? "Disable" : "Enable"} banner ${banner.name}`
            : `${enabled ? "Nonaktifkan" : "Aktifkan"} banner ${banner.name}`;
          const image = adImage.safeParse((banner.mediaId && previews[banner.mediaId]) || banner.imageUrl).data;
          const size = creativeSize(banner.position, false, banner);
          const daysLeft = Math.max(0, Math.ceil((Date.parse(banner.expiresAt) - now) / 86_400_000));
          return <tr key={banner.id}>
            <td><input className="size-4 accent-accent focus-visible:outline-focus" type="checkbox" data-testid={`ads-select-${banner.id}`} aria-label={(en ? "Select " : "Pilih ") + banner.name} checked={chosen.includes(banner.id)} disabled={busy}
              onChange={e => select(e.target.checked ? [...chosen, banner.id] : chosen.filter(id => id !== banner.id))} /></td>
            <td data-label="Pengiklan"><div className="flex flex-wrap items-center gap-2 md:min-w-28">
              {image && <div className="relative w-20 max-w-full overflow-hidden rounded-control bg-ui-surface-2"
                style={{ aspectRatio: size.width + "/" + size.height }}>
                <Image unoptimized src={image} fill sizes="80px" className="object-contain" alt="" decoding="async" />
              </div>}
              <div className="flex flex-wrap items-center gap-1">{banner.name} {banner.sponsor && <StatusBadge tone="gray">Sponsor</StatusBadge>}
                {banner.fallback && <StatusBadge tone="gray">Fallback</StatusBadge>}</div>
            </div></td>
            <td data-label="Posisi">{adSlots[banner.position]} · {banner.priority}</td>
            <td data-label={showTrash ? "Dihapus (WIB)" : "Mulai (WIB)"}>{dateLabel(showTrash && "deletedAt" in banner ? String(banner.deletedAt) : banner.startsAt ?? null)}</td>
            <td data-label="Berakhir (WIB)">{dateLabel(banner.expiresAt)}
              {!showTrash && status === "active" && <span className="block text-xs text-muted">{daysLeft} hari tersisa</span>}</td>
            <td data-label="Status"><StatusBadge tone={statusTones[status]}>{statusLabels[status]}</StatusBadge></td>
            <td data-label="Views" className="tabular-nums">{views.toLocaleString("id-ID")}</td><td data-label="Clicks" className="tabular-nums">{clicks.toLocaleString("id-ID")}</td>
            <td data-label="CTR" className="tabular-nums">{percentage(ctr)}{views < 100 && <span className="block text-xs text-muted">{en ? "Limited data" : "Data masih sedikit"}</span>}</td>
            <td data-label={en ? "Actions" : "Aksi"} className="min-w-[180px] align-middle text-right">
              {showTrash ? <div className="flex flex-wrap items-center justify-end gap-1">
                <Button disabled={busy} onClick={() => void save({ action: "restore", ids: [banner.id] })}>{en ? "Restore" : "Pulihkan"}</Button>
                <Button disabled={busy} variant="destructive" onClick={() => purge([banner.id])}>{en ? "Delete permanently" : "Hapus permanen"}</Button>
              </div> : <div role="group" aria-label={en ? "Banner actions" : "Aksi banner"} className="inline-flex items-center justify-end gap-1.5 whitespace-nowrap">
                <button data-tour="ads-switch" type="button" role="switch" aria-checked={enabled} aria-busy={isChanging}
                  aria-label={switchLabel} title={switchLabel} disabled={busy} data-testid={`ads-status-${banner.id}`}
                  onClick={() => toggleBanner(banner)}
                  className="inline-flex h-5 w-9 shrink-0 items-center rounded-full border border-ui-border-input bg-slate-200 p-0.5 transition-colors aria-checked:border-transparent aria-checked:bg-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none dark:bg-slate-700">
                  <span aria-hidden="true" className={`size-3.5 rounded-full bg-white shadow-sm transition-transform duration-150 motion-reduce:transition-none ${enabled ? "translate-x-4" : "translate-x-0"}`} />
                </button>
                <RowAction icon={Pencil} label="Edit banner" className={compactRowActionClass} disabled={busy} onClick={() => { setFeedback(""); setEditing(banner); }} />
                <RowAction icon={RotateCw} label={(en ? "Reset statistics for " : "Reset statistik ") + banner.name} className={compactRowActionClass}
                  disabled={busy || !(views || clicks)}
                  onClick={() => confirmDelete({
                    description: `Reset tayangan dan klik banner “${banner.name}”? Statistik lama tidak dapat dipulihkan.`,
                    onConfirm: () => void save({ action: "reset_stats", id: banner.id }),
                  })} />
                <RowAction icon={Trash2} label={en ? "Delete banner" : "Hapus banner"} className={compactRowActionClass + " " + dangerRowActionClass} disabled={busy}
                  onClick={() => confirmDelete({
                    description: en ? `Move banner “${banner.name}” to trash?` : `Pindahkan banner “${banner.name}” ke Tong Sampah?`, onConfirm: () => void save({ action: "delete", id: banner.id }),
                  })} />
              </div>}
            </td>
          </tr>;
        })}{!rows.length && <tr><td colSpan={10} className="text-muted">{showTrash ? (en ? "Trash is empty." : "Tong Sampah kosong.") : (en ? "No banners yet." : "Belum ada banner.")}</td></tr>}</tbody>
      </CollectionTable></LoadState>
      {showTrash && pages > 1 && <nav className="flex items-center gap-2" aria-label="Halaman Tong Sampah">
        <Button disabled={busy || page === 1} onClick={() => { select([]); setTrashPage(page - 1); }}>Sebelumnya</Button>
        <span>{page} / {pages}</span>
        <Button disabled={busy || page === pages} onClick={() => { select([]); setTrashPage(page + 1); }}>Berikutnya</Button>
      </nav>}
    </div>
    </TabPanel>
    <Modal open={!!editing} title={editing?.id ? "Edit banner" : "Tambah banner"} description="Atur gambar, posisi, dan durasi tayang."
      dismissible={!busy} onOpenChange={(open) => { if (!open) setEditing(undefined); }}>
      {feedback && editing && <p role="alert" className="mb-3 text-[var(--color-danger)]">{feedback}</p>}
      {editing && <BannerForm key={editing.id ?? "new"} banner={editing} previews={previews} categories={categories} canUpload={canUpload} busy={busy} save={(data) => save(data, true)} />}
    </Modal>
  </div>;
}
