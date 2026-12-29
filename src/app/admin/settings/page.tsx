import { creatorSocials } from "@/lib/admin-input";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/surface";
import { submissionDeliverySettings } from "@/server/services/submission-delivery";
import { getSiteProfile } from "@/server/services/admin-workspace";
import { field } from "../client";
import { adminActor, adminToken, Workspace } from "../workspace";
import { otpSettingsView } from "@/server/services/otp-settings";
import { readPracticeSettings } from "@/server/services/practice/workspace";
import { GlobalPracticeReset } from "./practice-panel";
import { OtpSettingsPanel } from "./otp-panel";
import { managePracticeSettings, saveDeliverySettings, saveSettings } from "./actions";

export const runtime = "nodejs";

export default async function Page({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string; delivery?: string; practice?: string }> }) {
  const actor = await adminActor("settings:manage");
  const state = await searchParams;
  const [info, delivery, otp, practice] = await Promise.all([getSiteProfile(), submissionDeliverySettings(),
    actor.isSuperAdmin ? otpSettingsView(await adminToken()) : null, actor.isSuperAdmin ? readPracticeSettings() : null]);
  return <Workspace title="Pengaturan">
    <Card><form data-tour="settings-identity" action={saveSettings} className="space-y-4">
      <h2 className="font-display text-xl font-bold">Identitas blog</h2>
      <label className="block">Judul situs<input className={field} name="title" defaultValue={info.title} required maxLength={100} /></label>
      <label className="block">Deskripsi<textarea className={field} name="description" defaultValue={info.description} maxLength={320} /></label>
      <label className="block">Portofolio<input className={field} name="portfolio" type="url" defaultValue={info.portfolio} /></label>
      <label className="block">Tentang blog ini<textarea className={field} name="about" defaultValue={info.about} maxLength={3000} rows={5} /></label>
      <fieldset className="grid gap-3 sm:grid-cols-2">
        <legend className="mb-2 font-semibold">Tautan profil pembuat</legend>
        {Object.entries(creatorSocials).map(([key, label]) => <label className="block" key={key}>
          {label}<input className={field} name={key} type={key === "email" ? "email" : "url"}
            maxLength={key === "email" ? 254 : 2048} defaultValue={info[key as keyof typeof creatorSocials]} />
        </label>)}
      </fieldset>
      {state.saved && <p role="status">Pengaturan disimpan.</p>}
      {state.error && <p role="alert">Periksa isian judul dan tautan.</p>}
      <Button type="submit">Simpan pengaturan</Button>
    </form></Card>
    {otp && <OtpSettingsPanel settings={otp} />}
    {practice && <Card id="practice-settings" className="space-y-4">
      <h2 className="font-display text-xl font-bold">Lab Latihan</h2>
      <form action={managePracticeSettings} className="space-y-3">
        <input type="hidden" name="intent" value="settings" />
        <label className="flex items-center gap-2"><input type="checkbox" name="enabled" data-testid="settings-practice-enabled-checkbox"
          defaultChecked={practice.enabled} />Aktifkan Lab Latihan</label>
        <label className="flex items-center gap-2"><input type="checkbox" name="performanceEnabled" data-testid="settings-practice-performance-checkbox"
          defaultChecked={practice.performanceEnabled} />Aktifkan Endpoint Performa</label>
        <Button type="submit" data-testid="settings-practice-save-button">Simpan pengaturan lab</Button>
      </form>
      <GlobalPracticeReset />
      {state.practice && <p role={state.practice === "error" ? "alert" : "status"} data-testid="settings-practice-result-status">
        {state.practice === "reset" ? "Semua workspace telah direset." : state.practice === "saved" ? "Pengaturan lab disimpan." : "Pengaturan lab tidak valid."}
      </p>}
    </Card>}

    <Card data-tour="settings-delivery" id="submission-delivery"><form action={saveDeliverySettings} className="space-y-4">
      <h2 className="font-display text-xl font-bold">Notifikasi feedback dan iklan</h2>
      <label className="block">Email admin<input className={field} name="email" type="email" defaultValue={delivery.email} placeholder="Alamat admin bawaan jika kosong" /></label>
      <fieldset className="grid gap-3 sm:grid-cols-2">
        <legend className="mb-2 font-semibold">Telegram</legend>
        <label>ID chat<input className={field} name="telegramChat" defaultValue={delivery.telegramChat} /></label>
        <label>Token bot<input className={field} name="telegramToken" type="password" autoComplete="new-password" placeholder={delivery.telegramConfigured ? "Tersimpan" : undefined} /></label>
        {delivery.telegramConfigured && <label className="flex items-center gap-2"><input type="checkbox" name="clearTelegram" />Hapus token Telegram</label>}
      </fieldset>
      <fieldset className="grid gap-3 sm:grid-cols-2">
        <legend className="mb-2 font-semibold">WhatsApp Cloud API</legend>
        <label>Nomor admin (kode negara)<input className={field} name="whatsappPhone" defaultValue={delivery.whatsappPhone} /></label>
        <label>Phone Number ID<input className={field} name="whatsappSender" defaultValue={delivery.whatsappSender} /></label>
        <label>Nama template notifikasi<input className={field} name="whatsappTemplate" defaultValue={delivery.whatsappTemplate} /></label>
        <label>Access token<input className={field} name="whatsappToken" type="password" autoComplete="new-password" placeholder={delivery.whatsappConfigured ? "Tersimpan" : undefined} /></label>
        <p className="text-sm text-muted sm:col-span-2">Gunakan template berbahasa Indonesia yang disetujui Meta dengan satu parameter isi untuk tautan dashboard.</p>
        {delivery.whatsappConfigured && <label className="flex items-center gap-2"><input type="checkbox" name="clearWhatsApp" />Hapus token WhatsApp</label>}
      </fieldset>
      {state.delivery === "saved" && <p role="status">Pengaturan notifikasi disimpan.</p>}
      {state.delivery === "error" && <p role="alert">Periksa format isian notifikasi.</p>}
      <Button type="submit">Simpan notifikasi</Button>
    </form></Card>
    <Card><h2 className="font-display text-xl font-bold">Layanan</h2>
      <p className="mt-2 text-sm text-muted">SMTP {process.env.SMTP_URL && process.env.SMTP_FROM ? "dikonfigurasi" : "belum dikonfigurasi"}. Embed didukung untuk YouTube dan Vimeo.</p>
    </Card>
  </Workspace>;
}
