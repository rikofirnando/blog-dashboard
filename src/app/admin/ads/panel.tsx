"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { adDevices, adSlots, adStatus, adTargets, type AdBanner, type AdSettings, type AdStats } from "@/lib/ads-input";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { Card, Table } from "@/components/ui/surface";
import { ApiError, dateLabel, field, request } from "../client";
import { useConfirmDelete } from "../confirm-delete";
import { RowAction, TableHeading } from "../data-controls";
import { StatusBadge } from "../status-badge";
import { uploadAsset, type MediaAsset } from "../media/upload";

type Banner = AdBanner;
type Category = { id: string; name: string };
const statusLabels = { active: "Aktif", scheduled: "Terjadwal", expired: "Kedaluwarsa", disabled: "Nonaktif" } as const;
const statusTones = { active: "green", scheduled: "amber", expired: "red", disabled: "gray" } as const;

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

function BannerForm({ banner, categories, canUpload, busy, save }: {
  banner: Partial<Banner>; categories: Category[]; canUpload: boolean; busy: boolean; save: (data: object) => Promise<void>;
}) {
  const [target, setTarget] = useState(banner.target ?? "article");
  const [explicitEnd, setExplicitEnd] = useState(!!banner.endAt);
  const start = wibParts(banner.startAt);
  const end = wibParts(banner.endAt ?? banner.expiresAt);
  const [position, setPosition] = useState(banner.position ?? "top");
  const [mediaId, setMediaId] = useState(banner.mediaId ?? "");
  const [assets, setAssets] = useState<MediaAsset[]>([]);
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
    setMessage("");
    void save({ action: "save", id: banner.id, restart: form.has("restart"), banner: {
      name: form.get("name"), url: form.get("url"), position, mediaId, enabled: form.has("enabled"),
      startAt: wibValue(form, "start"), endAt: explicitEnd ? wibValue(form, "end") : undefined,
      target, categoryIds: target === "category" ? form.getAll("categories") : [],
      devices: Object.fromEntries(Object.keys(adDevices).map((id) => [id, form.has(id)])),
      priority: Number(form.get("priority")), sponsor: form.has("sponsor"),
      duration: explicitEnd ? banner.duration ?? { days: 1, hours: 0, minutes: 0 } :
        { days: Number(form.get("days")), hours: Number(form.get("hours")), minutes: Number(form.get("minutes")) },
    } });
  }}>
    <label className="block">Nama pengiklan<input className={field} name="name" defaultValue={banner.name} required maxLength={120} /></label>
    <label className="block">URL tujuan (opsional)<input type="url" className={field} name="url" defaultValue={banner.url} maxLength={2048} /></label>
    <label className="block">Posisi<select className={field} value={position} onChange={(event) => setPosition(event.target.value as Banner["position"])}>
      {positions.map(([id, label]) => <option value={id} key={id}>{label}</option>)}
    </select></label>
    <p className="text-sm text-muted">{position === "right" ? "Banner kanan · 300 × 600 px atau 300 × 250 px." :
      "Banner horizontal · 728 × 90 px atau 800 × 120 px."}</p>
    <label className="block">Cari gambar di Pustaka Media<input type="search" className={field} maxLength={100} value={query}
      onChange={(event) => { setQuery(event.target.value); setPage(1); }} /></label>
    <label className="block">Gambar banner<select className={field} required value={mediaId} onChange={(event) => setMediaId(event.target.value)}>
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
          setMediaId(asset.id);
        } catch (error) { setMessage((error as Error).message); }
        finally { setUploading(false); }
      }} /></label>}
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
      {(Object.keys(adDevices) as (keyof typeof adDevices)[]).map((id) => <label key={id} className="flex items-center gap-2">
        <input className="accent-accent" type="checkbox" name={id} defaultChecked={banner.devices?.[id] ?? true} />{adDevices[id]}
      </label>)}
    </fieldset>
    <label className="flex items-center gap-2"><input className="accent-accent" type="checkbox" name="sponsor" defaultChecked={banner.sponsor} />Tampilkan badge Sponsor</label>
    <label className="flex items-center gap-2"><input type="checkbox" name="enabled" defaultChecked={banner.enabled ?? true} />Tampilkan banner</label>
    {banner.id && !explicitEnd && !banner.startAt && <label className="flex items-center gap-2"><input type="checkbox" name="restart" />Mulai ulang durasi dari sekarang</label>}
    <Button type="submit" disabled={busy || uploading}>{uploading ? "Memproses gambar…" : "Simpan banner"}</Button>
  </form>;
}

export function AdsPanel({ initial, canUpload, serverNow, stats, categories }: {
  initial: AdSettings; canUpload: boolean; serverNow: number; stats: AdStats; categories: Category[];
}) {
  const router = useRouter();
  const { confirmDelete, confirmation } = useConfirmDelete();
  const [ads, setAds] = useState(initial);
  const [now, setNow] = useState(serverNow);
  const [editing, setEditing] = useState<Partial<Banner>>();
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [saved, setSaved] = useState(false);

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
    setSaved(false);
    try {
      setAds(await request<AdSettings>("/api/admin/ads", "PATCH", data));
      setNow(Date.now());
      setSaved(true);
      if (close) setEditing(undefined);
      if ("action" in data && data.action === "reset_stats") router.refresh();
    } catch (error) {
      const messages: Record<string, string> = {
        AD_DIMENSIONS: "Proporsi gambar tidak sesuai dengan posisi. Pilih gambar mengikuti panduan ukuran.",
        AD_CATEGORY: "Kategori tidak tersedia. Pilih kembali kategori.",
        AD_DATES: "Waktu berakhir harus setelah waktu mulai.",
      };
      setFeedback((error instanceof ApiError && messages[error.code]) ||
        "Perubahan belum dapat disimpan. Periksa jadwal, kategori, perangkat, URL tujuan, dan gambar.");
    } finally { setBusy(false); }
  }

  return <div className="space-y-4">
    {confirmation}
    <Card>
      <form className="space-y-4" onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        void save({ action: "settings", preferences: {
          enabled: form.has("enabled"), slots: Object.fromEntries(positions.map(([id]) => [id, form.has(id)])),
          interval: Number(form.get("interval")), closeClicks: Number(form.get("closeClicks")), rotation: form.get("rotation"),
        } });
      }}>
        <label className="flex items-center gap-2 font-semibold"><input type="checkbox" name="enabled" defaultChecked={ads.enabled} />Tampilkan semua iklan</label>
        <fieldset className="flex flex-wrap gap-4"><legend className="mb-2">Posisi yang ditampilkan</legend>
          {positions.map(([id, label]) => <label className="flex items-center gap-2" key={id}>
            <input type="checkbox" name={id} defaultChecked={ads.slots[id]} />{label}
          </label>)}
        </fieldset>
        <div className="grid gap-3 sm:grid-cols-2">
          <label>Interval slideshow (detik)<input className={field} name="interval" type="number" min={1} max={300} defaultValue={ads.interval} required /></label>
          <label>Jumlah klik × untuk menutup iklan<input className={field} name="closeClicks" type="number" min={1} max={20} defaultValue={ads.closeClicks} required />
            <span className="mt-1 block text-xs text-muted">Jeda minimal 1 detik antar-klik. Hitungan direset saat halaman dibuka ulang.</span>
          </label>
        </div>
        <label className="block max-w-md">Mode rotasi slot<select className={field} name="rotation" defaultValue={ads.rotation}>
          <option value="priority">Prioritas Urutan Slide</option><option value="random">Acak</option>
        </select></label>
        <Button type="submit" disabled={busy}>Simpan pengaturan</Button>
      </form>
    </Card>
    <div className="flex items-center justify-between gap-2">
      <h2 className="font-display text-xl font-semibold">Banner</h2>
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="outline" disabled={busy} onClick={() => router.refresh()}><Icon name="refresh" />Segarkan statistik</Button>
        <Button disabled={busy} onClick={() => { setFeedback(""); setEditing({}); }}><Icon name="plus" />Tambah banner</Button>
      </div>
    </div>
    {saved && <p role="status">Perubahan disimpan.</p>}
    {feedback && !editing && <p role="alert">{feedback}</p>}
    <Table><thead><tr><TableHeading icon="person">Pengiklan</TableHeading><TableHeading icon="grid">Posisi</TableHeading>
      <TableHeading icon="calendar">Mulai (WIB)</TableHeading><TableHeading icon="calendar">Berakhir (WIB)</TableHeading>
      <TableHeading icon="filter">Status</TableHeading><TableHeading icon="preview">Views</TableHeading>
      <TableHeading icon="link">Clicks</TableHeading><TableHeading icon="list">CTR %</TableHeading><TableHeading icon="options">Actions</TableHeading></tr></thead>
      <tbody>{ads.banners.map((banner) => {
        const status = adStatus(ads, banner, now);
        const { views, clicks } = stats[banner.id] ?? { views: 0, clicks: 0 };
        return <tr key={banner.id}>
          <td>{banner.name} {banner.sponsor && <StatusBadge tone="gray">Sponsor</StatusBadge>}</td>
          <td>{adSlots[banner.position]} · {banner.priority}</td>
          <td className="whitespace-nowrap">{dateLabel(banner.startsAt ?? null)}</td>
          <td className="whitespace-nowrap">{dateLabel(banner.expiresAt)}</td>
          <td><StatusBadge tone={statusTones[status]}>{statusLabels[status]}</StatusBadge></td>
          <td className="tabular-nums">{views.toLocaleString("id-ID")}</td><td className="tabular-nums">{clicks.toLocaleString("id-ID")}</td>
          <td className="tabular-nums">{(views ? clicks / views : 0).toLocaleString("id-ID", { style: "percent", maximumFractionDigits: 2 })}</td>
          <td><div className="flex gap-1"><RowAction icon="edit" label={"Edit " + banner.name} disabled={busy} onClick={() => { setFeedback(""); setEditing(banner); }} />
          <RowAction icon="refresh" label={"Reset statistik " + banner.name} disabled={busy || !(views || clicks)}
            onClick={() => void save({ action: "reset_stats", id: banner.id })} />
          <RowAction icon="trash" label={"Hapus " + banner.name} disabled={busy} onClick={() => confirmDelete({
            description: `Hapus banner “${banner.name}” beserta statistiknya?`, onConfirm: () => void save({ action: "delete", id: banner.id }),
          })} /></div></td></tr>;
      })}{!ads.banners.length && <tr><td colSpan={9} className="text-muted">Belum ada banner.</td></tr>}</tbody>
    </Table>
    <Modal open={!!editing} title={editing?.id ? "Edit banner" : "Tambah banner"} description="Atur gambar, posisi, dan durasi tayang."
      dismissible={!busy} onOpenChange={(open) => { if (!open) setEditing(undefined); }}>
      {feedback && editing && <p role="alert" className="mb-3 text-[var(--color-danger)]">{feedback}</p>}
      {editing && <BannerForm key={editing.id ?? "new"} banner={editing} categories={categories} canUpload={canUpload} busy={busy} save={(data) => save(data, true)} />}
    </Modal>
  </div>;
}
