"use client";

import { useDashboardEnglish } from "../language";
import { toast } from "../ui/feedback";
import { BannerPerformance } from "./performance";
import Image from "next/image";

import { SubmissionInbox, type InboxRow } from "../submission-inbox";
import { bannerSlots, readAdPositions } from "@/lib/public-submissions";
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { creativeSize, adImage, defaultSize, placements, sizes, adDevices, adSlots, adStatus, adTargets, type AdBanner, type AdSettings, type AdStats } from "@/lib/ads-input";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { Card, Table } from "@/components/ui/surface";
import { ApiError, dateLabel, field, request } from "../client";
import { useConfirmDelete } from "../confirm-delete";
import { RowAction, SelectAll, TableHeading } from "../data-controls";
import { StatusBadge } from "../status-badge";
import { uploadAsset, type MediaAsset } from "../media/upload";

type Banner = AdBanner;
type Category = { id: string; name: string };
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
    <label className="block">Posisi<select className={field} value={position} onChange={(event) => { setPosition(event.target.value as Banner["position"]); setPreset(undefined); setMobilePreset(undefined); }}>
      {positions.map(([id, label]) => <option value={id} key={id}>{label}</option>)}
    </select></label>
    <p className="text-sm text-muted">{placements[position]} · {bannerSlots[position].join(" · ")}</p>
    <label className="block">Jenis iklan<select data-testid="ads-kind-select" className={field} value={kind} onChange={e => setKind(e.target.value as Banner["kind"])}>
      <option value="image">Banner gambar</option><option value="promo">Kartu sponsor / promosi</option>
    </select></label>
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
    <label className="block">Gambar banner<select className={field} required={!imageUrl} value={imageUrl ? "" : mediaId} onChange={(event) => { setMediaId(event.target.value); setSelectedUrl(assets.find(asset => asset.id === event.target.value)?.url); setImageUrl(""); }}>
      <option value="">Pilih gambar</option>
      {mediaId && !assets.some(({ id }) => id === mediaId) && <option value={mediaId}>Gambar terpilih</option>}
      {assets.map((asset) => <option value={asset.id} key={asset.id}>{asset.originalName ?? "Gambar"} · {asset.width} × {asset.height}</option>)}
    </select></label>
    {(page > 1 || more) && <div className="flex gap-2">
      <Button variant="outline" disabled={page === 1} onClick={() => setPage(page - 1)}>Sebelumnya</Button>
      <Button variant="outline" disabled={!more} onClick={() => setPage(page + 1)}>Berikutnya</Button>
    </div>}
    {canUpload && <label className="block">Unggah gambar<input className={field} type="file" accept="image/*" disabled={busy || uploading}
      onChange={async (event) => {
        const file = event.currentTarget.files?.[0];
        if (!file) return;
        setUploading(true);
        setMessage("");
        try {
          const asset = await uploadAsset(file, () => {});
          if (asset.kind !== "image" || !asset.url) throw new Error("Pilih berkas gambar.");
          setAssets((current) => [asset, ...current.filter(({ id }) => id !== asset.id)]);
          setMediaId(asset.id); setSelectedUrl(asset.url); setImageUrl("");
        } catch (error) { setMessage((error as Error).message); }
        finally { setUploading(false); }
      }} /></label>}
    <label className="block">Mode gambar<select data-testid="ads-fit-select" className={field} value={fit} onChange={e => setFit(e.target.value as Banner["fit"])}>
      <option value="contain">Utuh (contain)</option><option value="cover">Penuhi bingkai (cover)</option>
    </select></label>
    </>}
    <fieldset className="grid gap-3 sm:grid-cols-2">
      <legend className="font-semibold">Ukuran kreatif</legend>
      {[false, true].map(small => <label key={String(small)}>{small ? "Ponsel dan tablet" : "Desktop"}
        <select data-testid={small ? "ads-mobile-size-select" : "ads-desktop-size-select"} className={field}
          value={(small ? mobilePreset : preset) ?? defaultSize(position, small)}
          onChange={e => (small ? setMobilePreset : setPreset)(e.target.value as Banner["preset"])}>
          {sizes.map(value => <option key={value} value={value}>{value === "auto" ? "Responsif / Auto" : value === "custom" ? "Kustom" : value.replace("x", " × ")}</option>)}
        </select></label>)}
      <label>Lebar maks. (px)<input data-testid="ads-width-input" className={field} type="number" min={120} max={1200} required={custom}
        value={maxWidth ?? ""} onChange={e => setMaxWidth(e.target.value ? Number(e.target.value) : undefined)} /></label>
      <label>Tinggi maks. (px)<input data-testid="ads-height-input" className={field} type="number" min={50} max={900} required={custom}
        value={maxHeight ?? ""} onChange={e => setMaxHeight(e.target.value ? Number(e.target.value) : undefined)} /></label>
    </fieldset>
    <p className="text-xs text-muted">Ukuran kustom berlaku pada perangkat yang memilih Kustom. Jika kedua perangkat memakai preset biasa, batas ukuran berlaku untuk keduanya.</p>
    <section data-testid="ads-creative-preview" className="space-y-2 rounded-lg border border-rule p-3">
      <label className="flex flex-wrap items-center gap-2 text-sm"><input type="checkbox" checked={mobile} onChange={e => setMobile(e.target.checked)} />
        Pratinjau ponsel · {size.width} × {size.height} px</label>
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
    <fieldset className="grid gap-2 sm:grid-cols-2">
      <legend className="font-semibold">Tanggal & Waktu Mulai WIB</legend>
      <label>Tanggal Mulai<input className={field} name="startDate" type="date" defaultValue={start.date} /></label>
      <label>Jam Mulai (WIB)<input className={field} name="startTime" type="time" defaultValue={start.time} /></label>
      <p className="text-xs text-muted sm:col-span-2">Kosongkan untuk mulai saat banner pertama kali disimpan.</p>
    </fieldset>
    <label className="block">Jadwal berakhir<select className={field} value={explicitEnd ? "end" : "duration"}
      onChange={(event) => setExplicitEnd(event.target.value === "end")}>
      <option value="duration">Durasi Tayang</option><option value="end">Tanggal & Waktu Berakhir</option>
    </select></label>
    {explicitEnd ? <fieldset className="grid gap-2 sm:grid-cols-2"><legend className="font-semibold">Tanggal & Waktu Berakhir WIB</legend>
      <label>Tanggal Berakhir<input className={field} name="endDate" type="date" required defaultValue={end.date} /></label>
      <label>Jam Berakhir (WIB)<input className={field} name="endTime" type="time" required defaultValue={end.time} /></label>
    </fieldset> : <fieldset className="grid grid-cols-3 gap-2"><legend className="font-semibold">Durasi Tayang</legend>
      {([["days", "Hari", 365], ["hours", "Jam", 23], ["minutes", "Menit", 59]] as const).map(([key, label, max]) =>
        <label key={key}>{label}<input className={field} name={key} type="number" required min={0} max={max}
          defaultValue={banner.duration?.[key] ?? (key === "days" ? 1 : 0)} /></label>)}
    </fieldset>}
    <div className="grid gap-3 sm:grid-cols-2">
      <label>Target halaman<select className={field} value={target} onChange={(event) => setTarget(event.target.value as Banner["target"])}>
        {Object.entries(adTargets).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
      </select></label>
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
    <div className="grid gap-2 sm:grid-cols-2">
      <label>Maksimal tayangan<input className={field} name="maxViews" type="number" min={0} max={1_000_000_000} defaultValue={banner.maxViews ?? 0} required /></label>
      <label>Maksimal klik<input className={field} name="maxClicks" type="number" min={0} max={1_000_000_000} defaultValue={banner.maxClicks ?? 0} required /></label>
      <p className="text-xs text-muted sm:col-span-2">Isi 0 untuk penayangan tanpa batas.</p>
    </div>
    <label className="flex items-center gap-2"><input type="checkbox" name="fallback" defaultChecked={banner.fallback} />Banner fallback saat slot kosong</label>
    <label className="flex items-center gap-2"><input className="accent-accent" type="checkbox" name="sponsor" defaultChecked={banner.sponsor} />Gunakan label Sponsor pada halaman selain artikel</label>
    <label className="block">Status<select data-testid="ads-status-select" name="status" className={field} defaultValue={banner.draft ? "draft" : banner.enabled === false ? "disabled" : "active"}>
      <option value="active">Aktif</option><option value="disabled">Nonaktif</option><option value="draft">Draft</option>
    </select></label>
    {banner.id && !explicitEnd && !banner.startAt && <label className="flex items-center gap-2"><input type="checkbox" name="restart" />Mulai ulang durasi dari sekarang</label>}
    <Button type="submit" disabled={busy || uploading}>{uploading ? "Memproses gambar…" : "Simpan banner"}</Button>
  </form>;
}

export function AdsPanel({ initial: ads, trash, revision, canUpload, serverNow, stats, categories, previews, requests, requestsTab, requestPage, focus }: {
  revision: string; trash: (Banner & { deletedAt: string })[]; initial: AdSettings; canUpload: boolean; serverNow: number; stats: AdStats; categories: Category[]; previews: Record<string, string | undefined>; requests: Parameters<typeof SubmissionInbox>[0]["inbox"]; requestsTab: boolean; requestPage: number; focus?: string;
}) {
  const router = useRouter();
  const { confirmDelete, confirmation } = useConfirmDelete();
  const [showRequests, setShowRequests] = useState(requestsTab);
  const en = useDashboardEnglish();
  const [refreshing, startRefresh] = useTransition();
  const refresh = () => startRefresh(() => router.refresh());
  const [showTrash, setShowTrash] = useState(false);
  const [selected, select] = useState<string[]>([]);
  const [trashPage, setTrashPage] = useState(1);
  const pages = Math.max(1, Math.ceil(trash.length / 100));
  const page = Math.min(trashPage, pages);
  const rows = showTrash ? trash.slice((page - 1) * 100, page * 100) : ads.banners;
  const chosen = rows.filter(row => selected.includes(row.id)).map(row => row.id);
  const [now, setNow] = useState(serverNow);
  const [editing, setEditing] = useState<Partial<Banner>>();
  const [saving, setBusy] = useState(false);
  const busy = refreshing || saving;
  const [feedback, setFeedback] = useState("");

  useEffect(() => {
    const changes = ads.banners.flatMap(({ startsAt, expiresAt }) => [startsAt ? Date.parse(startsAt) : 0, Date.parse(expiresAt)])
      .filter((date) => date > now);
    if (!changes.length) return;
    const wait = Math.min(2_147_483_647, Math.max(0, Math.min(...changes) - Date.now()));
    const timer = setTimeout(() => setNow(Date.now()), wait);
    return () => clearTimeout(timer);
  }, [ads.banners, now]);

  async function save(data: object, close = false) {
    setBusy(true);
    setFeedback("");
    try {
      await request("/api/admin/ads", "PATCH", data);
      setNow(Date.now());
      toast({ message: en ? "Changes saved." : "Perubahan disimpan." });
      if (close) setEditing(undefined);
      select([]);
      refresh();
    } catch (error) {
      const messages: Record<string, string> = {
        TRASH_CHANGED: "Isi Tong Sampah berubah. Segarkan daftar sebelum mengosongkannya.",
        AD_LIMIT: "Daftar utama dapat memuat maksimal 100 banner.",
        AD_IMAGE: "Gambar belum tersedia. Pilih gambar yang siap digunakan.",
        AD_CATEGORY: "Kategori tidak tersedia. Pilih kembali kategori.",
        AD_DATES: "Waktu berakhir harus setelah waktu mulai.",
      };
      setFeedback((error instanceof ApiError && messages[error.code]) ||
        "Perubahan belum dapat disimpan. Periksa jadwal, kategori, perangkat, URL tujuan, dan gambar.");
    } finally { setBusy(false); }
  }

  function purge(ids: string[]) {
    confirmDelete({ description: en ? `Permanently delete ${ids.length} banners and their statistics? This cannot be undone.` : `Hapus permanen ${ids.length} banner beserta statistiknya? Tindakan ini tidak dapat dibatalkan.`,
      onConfirm: () => void save({ action: "purge", ids }) });
  }

  const active = ads.banners.filter((banner) => adStatus(ads, banner, now, stats[banner.id]) === "active").length;
  const totals = ads.banners.reduce(({ views, clicks }, { id }) => ({
    views: views + (stats[id]?.views ?? 0), clicks: clicks + (stats[id]?.clicks ?? 0),
  }), { views: 0, clicks: 0 });
  const percentage = (ctr: number) => ctr.toLocaleString("id-ID", { style: "percent", maximumFractionDigits: 2 });

  return <div className="space-y-4">
    {confirmation}
    <div className="flex flex-wrap gap-2">
      <Button variant={showRequests ? "outline" : "default"} aria-pressed={!showRequests} onClick={() => setShowRequests(false)}>Banner</Button>
      <Button variant={showRequests ? "default" : "outline"} aria-pressed={showRequests} onClick={() => setShowRequests(true)}>
        Pengajuan Kerja Sama Iklan ({requests.newCount} baru)
      </Button>
    </div>
    {showRequests && <SubmissionInbox inbox={requests} page={requestPage} ad focus={focus} onBanner={(entry: InboxRow) => {
      setFeedback("");
      setEditing({ name: entry.name, position: readAdPositions(entry.positions, entry.category)[0] });
    }} />}
    <div hidden={showRequests} className="space-y-4">
      {!showTrash && <><div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {([
          ["Banner Aktif", active, "image"], ["Total Tayangan", totals.views, "preview"],
          ["Total Klik", totals.clicks, "link"], ["Rata-rata CTR", percentage(totals.views ? totals.clicks / totals.views : 0), "chart"],
        ] as const).map(([label, value, icon]) => <Card key={label}>
          <dl><dt className="flex items-center gap-2 text-sm text-muted"><Icon name={icon} />{label}</dt>
          <dd className="mt-2 text-2xl font-bold text-accent">{value.toLocaleString("id-ID")}</dd></dl>
        </Card>)}
      </div>
      <BannerPerformance banners={ads.banners} stats={stats} /></>}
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
        <div className="grid gap-3 lg:grid-cols-2">
          <Card className="space-y-4">
            <h2 className="flex items-center gap-2 border-b border-rule pb-3 font-display text-lg font-bold"><Icon name="settings" />Pengaturan Slot Artikel</h2>
            <label className="flex items-center gap-2 font-semibold"><input type="checkbox" name="enabled" defaultChecked={ads.enabled} />Tampilkan semua iklan</label>
            <fieldset className="flex flex-wrap gap-4"><legend className="mb-2">Posisi yang ditampilkan</legend>
              {positions.map(([id, label]) => <label className="flex items-center gap-2" key={id}>
                <input type="checkbox" name={id} defaultChecked={ads.slots[id]} />{label}
              </label>)}
            </fieldset>
            <fieldset className="flex flex-wrap gap-3" data-testid="ads-vacancy-settings">
              <legend className="mb-2">Tampilkan “Ruang Iklan Tersedia” jika kosong</legend>
              {positions.map(([id, label]) => <label key={id}><input type="checkbox" name={"empty-" + id} defaultChecked={ads.empty[id]} /> {label}</label>)}
            </fieldset>
            <div className="grid gap-2 sm:grid-cols-2">
              <label>Setelah paragraf ke-<input data-testid="ads-after-input" className={field} name="after" type="number" min={1} max={10000}
                defaultValue={ads.afterParagraph} placeholder="Otomatis (50%)" /></label>
              <label>Minimal paragraf<input data-testid="ads-minimum-input" className={field} name="minimum" type="number" min={4} max={10000} required defaultValue={ads.minParagraphs} /></label>
            </div>
            <label className="block">Batas tampil per sesi pembaca<input className={field} name="frequencyCap" type="number" min={0} max={100}
              defaultValue={ads.frequencyCap} required /><span className="mt-1 block text-xs text-muted">0 = tanpa batas per sesi.</span></label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label>Jumlah klik × untuk menutup iklan<input className={field} name="closeClicks" type="number" min={1} max={20} defaultValue={ads.closeClicks} required /></label>
              <label>Jeda minimum antar-klik (detik)<input className={field} name="closeDelay" type="number" min={0} max={60} defaultValue={ads.closeDelay} required /></label>
            </div>
          </Card>
          <Card className="space-y-4">
            <h2 className="flex items-center gap-2 border-b border-rule pb-3 font-display text-lg font-bold"><Icon name="play" />Slideshow</h2>
            <label className="block">Interval slideshow (detik)<input className={field} name="interval" type="number" min={1} max={300} defaultValue={ads.interval} required /></label>
            <label className="block">Mode rotasi slot<select className={field} name="rotation" defaultValue={ads.rotation}>
              <option value="priority">Prioritas Urutan</option><option value="random">Acak</option><option value="ctr">CTR Tertinggi</option>
            </select></label>
            <label className="block">Efek transisi slideshow<select className={field} name="transition" defaultValue={ads.transition}>
              <option value="fade">Fade Halus</option><option value="slide">Geser Horizontal</option><option value="none">Tanpa Efek</option>
            </select></label>
            <label className="flex items-center gap-2"><input type="checkbox" name="pauseOnHover" defaultChecked={ads.pauseOnHover} />Jeda slideshow saat kursor hover</label>
          </Card>
        </div>
        <div className="flex justify-end"><Button type="submit" disabled={busy}><Icon name="save" />Simpan pengaturan</Button></div>
      </form>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-xl font-semibold">{showTrash ? (en ? "Trash" : "Tong Sampah") : "Banner"}</h2>
        <Button variant="outline" data-testid="ads-trash-toggle" disabled={busy} onClick={() => { setShowTrash(!showTrash); select([]); }}>
          {showTrash ? (en ? "Back to banners" : "Kembali ke Banner") : `${en ? "Trash" : "Tong Sampah"} (${trash.length})`}</Button>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" disabled={busy} onClick={refresh}><Icon name="refresh" />Segarkan statistik</Button>
          <Button disabled={busy} onClick={() => { setFeedback(""); setEditing({}); }}><Icon name="plus" />Tambah banner</Button>
        </div>
      </div>
      {feedback && !editing && <p role="alert">{feedback}</p>}
      <div className="flex flex-wrap items-center gap-2" aria-busy={busy}>
        <span role="status">{busy ? (en ? "Saving..." : "Menyimpan...") : chosen.length + (en ? " selected" : " banner dipilih")}</span>
        {showTrash ? <>
          <Button disabled={busy || !chosen.length} onClick={() => void save({ action: "restore", ids: chosen })}>{en ? "Restore selected" : "Pulihkan terpilih"}</Button>
          <Button variant="destructive" disabled={busy || !chosen.length} onClick={() => purge(chosen)}>{en ? "Delete selected permanently" : "Hapus terpilih permanen"}</Button>
          <Button variant="destructive" disabled={busy || !trash.length} onClick={() => confirmDelete({ all: true,
            description: en ? `Permanently delete all ${trash.length} archived banners? This cannot be undone.` : `Hapus permanen seluruh ${trash.length} banner di Tong Sampah? Tindakan ini tidak dapat dibatalkan.`,
            onConfirm: () => void save({ action: "empty_trash", revision, confirmation: "HAPUS" }) })}>{en ? "Empty trash" : "Kosongkan tong sampah"}</Button>
        </> : <>
          <Button variant="outline" disabled={busy || !active} onClick={() => confirmDelete({ title: en ? "Disable all banners?" : "Matikan semua banner?", label: en ? "Disable" : "Matikan",
            description: en ? "All currently active banners will stop serving." : "Semua banner yang sedang aktif akan dinonaktifkan.", onConfirm: () => void save({ action: "disable_all" }) })}>{en ? "Disable all" : "Matikan semua"}</Button>
          <Button variant="outline" disabled={busy || !chosen.length} onClick={() => void save({ action: "disable", ids: chosen })}>{en ? "Disable selected" : "Matikan terpilih"}</Button>
          <Button variant="destructive" disabled={busy || !chosen.length} onClick={() => confirmDelete({
            description: en ? `Move ${chosen.length} selected banners to trash?` : `Pindahkan ${chosen.length} banner terpilih ke Tong Sampah?`, onConfirm: () => void save({ action: "trash", ids: chosen }) })}>{en ? "Delete selected" : "Hapus terpilih"}</Button>
          <Button variant="destructive" disabled={busy || !rows.length} onClick={() => confirmDelete({ all: true,
            description: en ? `Move all ${rows.length} banners to trash?` : `Pindahkan semua ${rows.length} banner ke Tong Sampah?`, onConfirm: () => void save({ action: "trash_all", confirmation: "HAPUS" }) })}>{en ? "Delete all" : "Hapus semua"}</Button>
        </>}
      </div>
      {showTrash && <p>{en ? "Restored banners return as disabled." : "Banner yang dipulihkan kembali dengan status Nonaktif."}</p>}
      <Table><thead><tr><th><SelectAll checked={!!rows.length && chosen.length === rows.length} partial={!!chosen.length} disabled={busy || !rows.length}
        onChange={() => select(chosen.length === rows.length ? [] : rows.map(row => row.id))} /></th><TableHeading icon="person">Pengiklan</TableHeading><TableHeading icon="grid">Posisi</TableHeading>
        <TableHeading icon="calendar">{showTrash ? (en ? "Deleted (WIB)" : "Dihapus (WIB)") : "Mulai (WIB)"}</TableHeading><TableHeading icon="calendar">Berakhir (WIB)</TableHeading>
        <TableHeading icon="filter">Status</TableHeading><TableHeading icon="preview">Views</TableHeading>
        <TableHeading icon="link">Clicks</TableHeading><TableHeading icon="list">CTR %</TableHeading><TableHeading icon="options">Actions</TableHeading></tr></thead>
        <tbody>{rows.map((banner) => {
          const status = showTrash ? "disabled" : adStatus(ads, banner, now, stats[banner.id]);
          const { views, clicks } = stats[banner.id] ?? { views: 0, clicks: 0 };
          return <tr key={banner.id}>
            <td><input type="checkbox" data-testid={`ads-select-${banner.id}`} aria-label={(en ? "Select " : "Pilih ") + banner.name} checked={chosen.includes(banner.id)} disabled={busy}
              onChange={e => select(e.target.checked ? [...chosen, banner.id] : chosen.filter(id => id !== banner.id))} /></td>
            <td><div className="flex min-w-40 items-center gap-3">
              {banner.mediaId && previews[banner.mediaId] && <Image unoptimized src={previews[banner.mediaId]!} width={64} height={44}
                className="h-11 w-16 shrink-0 rounded border border-rule bg-paper object-contain" alt="" decoding="async" />}
              <div className="flex flex-wrap items-center gap-1">{banner.name} {banner.sponsor && <StatusBadge tone="gray">Sponsor</StatusBadge>}
                {banner.fallback && <StatusBadge tone="gray">Fallback</StatusBadge>}</div>
            </div></td>
            <td>{adSlots[banner.position]} · {banner.priority}</td>
            <td className="whitespace-nowrap">{dateLabel(showTrash && "deletedAt" in banner ? String(banner.deletedAt) : banner.startsAt ?? null)}</td>
            <td className="whitespace-nowrap">{dateLabel(banner.expiresAt)}</td>
            <td><StatusBadge tone={statusTones[status]}>{statusLabels[status]}</StatusBadge></td>
            <td className="tabular-nums">{views.toLocaleString("id-ID")}</td><td className="tabular-nums">{clicks.toLocaleString("id-ID")}</td>
            <td className="tabular-nums">{percentage(views ? clicks / views : 0)}</td>
            <td><div className="flex gap-1">{showTrash ? <>
              <Button disabled={busy} onClick={() => void save({ action: "restore", ids: [banner.id] })}>{en ? "Restore" : "Pulihkan"}</Button>
              <Button disabled={busy} variant="destructive" onClick={() => purge([banner.id])}>{en ? "Delete permanently" : "Hapus permanen"}</Button>
            </> : <><select aria-label={"Status " + banner.name} disabled={busy} data-testid={`ads-status-${banner.id}`} value={banner.draft ? "draft" : banner.enabled ? "active" : "disabled"}
              onChange={e => void save({ action: "status", id: banner.id, status: e.target.value })}>
              <option value="active">Aktif</option><option value="disabled">Nonaktif</option><option value="draft">Draft</option></select>
            <RowAction icon="edit" label={"Edit " + banner.name} disabled={busy} onClick={() => { setFeedback(""); setEditing(banner); }} />
            <RowAction icon="refresh" label={"Reset statistik " + banner.name} disabled={busy || !(views || clicks)}
              onClick={() => void save({ action: "reset_stats", id: banner.id })} />
            <RowAction icon="trash" label={"Hapus " + banner.name} disabled={busy} onClick={() => confirmDelete({
              description: `Pindahkan banner “${banner.name}” ke Tong Sampah?`, onConfirm: () => void save({ action: "delete", id: banner.id }),
            })} /></>}</div></td></tr>;
        })}{!rows.length && <tr><td colSpan={10} className="text-muted">Belum ada banner.</td></tr>}</tbody>
      </Table>
      {showTrash && pages > 1 && <nav className="flex items-center gap-2" aria-label="Halaman Tong Sampah">
        <Button disabled={busy || page === 1} onClick={() => { select([]); setTrashPage(page - 1); }}>Sebelumnya</Button>
        <span>{page} / {pages}</span>
        <Button disabled={busy || page === pages} onClick={() => { select([]); setTrashPage(page + 1); }}>Berikutnya</Button>
      </nav>}
    </div>
    <Modal open={!!editing} title={editing?.id ? "Edit banner" : "Tambah banner"} description="Atur gambar, posisi, dan durasi tayang."
      dismissible={!busy} onOpenChange={(open) => { if (!open) setEditing(undefined); }}>
      {feedback && editing && <p role="alert" className="mb-3 text-[var(--color-danger)]">{feedback}</p>}
      {editing && <BannerForm key={editing.id ?? "new"} banner={editing} previews={previews} categories={categories} canUpload={canUpload} busy={busy} save={(data) => save(data, true)} />}
    </Modal>
  </div>;
}
