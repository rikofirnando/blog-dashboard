import { FlaskConical, Globe, Mail, MessageCircle, Send, TriangleAlert } from "lucide-react";
import { creatorSocials } from "@/lib/admin-input";
import { Card } from "@/components/ui/surface";
import { SocialIcon } from "@/components/ui/social-icon";
import { submissionDeliverySettings } from "@/server/services/submission-delivery";
import { smtpReady } from "@/server/services/smtp";
import { StatusBadge } from "../status-badge";
import { getSiteProfile } from "@/server/services/admin-workspace";
import { adminActor, adminToken, Workspace } from "../workspace";
import { otpSettingsView } from "@/server/services/otp-settings";
import { readPracticeSettings } from "@/server/services/practice/workspace";
import { GlobalPracticeReset } from "./practice-panel";
import { OtpSettingsPanel } from "./otp-panel";
import { managePracticeSettings, saveDeliverySettings, saveSettings } from "./actions";
import { DescriptionField, SettingsForm, SettingsTabs } from "./settings-controls";
import { settingsField as field, settingsSwitch } from "./styles";

export const runtime = "nodejs";

const examples = {
  linkedin: "https://www.linkedin.com/in/nama",
  github: "https://github.com/nama",
  x: "https://x.com/nama",
  instagram: "https://www.instagram.com/nama",
  threads: "https://www.threads.com/@nama",
  youtube: "https://www.youtube.com/@nama",
  telegram: "https://t.me/nama",
  website: "https://contoh.id",
  email: "halo@contoh.id",
};

export default async function Page({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string; delivery?: string; practice?: string }> }) {
  const actor = await adminActor("settings:manage");
  const state = await searchParams;
  const [info, delivery, otp, practice] = await Promise.all([getSiteProfile(), submissionDeliverySettings(),
    actor.isSuperAdmin ? otpSettingsView(await adminToken()) : null, actor.isSuperAdmin ? readPracticeSettings() : null]);

  const notificationSmtp = smtpReady();
  return <Workspace title="Pengaturan">
    <SettingsTabs panels={{
      identitas: <SettingsForm action={saveSettings} tour="settings-identity" key={JSON.stringify(info)}>
        <Card className="grid gap-x-4 gap-y-4 !p-5">
          <h2 className="text-base font-semibold">Identitas blog</h2>
          <label className="block font-medium">Judul situs<input className={field} name="title" defaultValue={info.title} required maxLength={100} /></label>
          <DescriptionField initial={info.description} />
          <label className="block font-medium">Portofolio<input className={field} name="portfolio" type="url" defaultValue={info.portfolio} /></label>
          <label className="block font-medium">Tentang blog ini
            <textarea className={`${field} h-auto py-2`} name="about" defaultValue={info.about} maxLength={3000} rows={5} aria-describedby="settings-about-hint" />
            <span id="settings-about-hint" className="mt-1.5 block font-normal text-muted">Paragraf pertama tampil di halaman Tentang dalam Bahasa Indonesia.</span>
          </label>
        </Card>
        <Card className="space-y-4 !p-5">
          <h2 className="text-base font-semibold">Tautan profil</h2>
          <div className="grid gap-x-4 gap-y-4 sm:grid-cols-2">
            {(Object.keys(creatorSocials) as (keyof typeof creatorSocials)[]).map(key => <label className="min-w-0 font-medium" key={key}>
              {creatorSocials[key]}
              <span className="relative block">
                <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-muted [&_svg]:size-4">
                  {key === "email" ? <Mail size={16} aria-hidden="true" /> : key === "website" ? <Globe size={16} aria-hidden="true" /> : <SocialIcon name={key} />}
                </span>
                <input className={`${field} pl-9`} name={key} type={key === "email" ? "email" : "url"} placeholder={examples[key]}
                  maxLength={key === "email" ? 254 : 2048} defaultValue={info[key]} />
              </span>
              {key === "email" && <span className="mt-1.5 block font-normal text-muted">Dipakai sebagai alamat kontak di blog publik.</span>}
            </label>)}
          </div>
        </Card>
        {state.saved && <p role="status">Pengaturan disimpan.</p>}
        {state.error && <p role="alert">Periksa isian judul dan tautan.</p>}
      </SettingsForm>,
      kanal: otp && <OtpSettingsPanel settings={otp} />,
      notifikasi: <section id="submission-delivery" className="space-y-4" data-tour="settings-delivery">
        <p className="text-sm text-muted">Tujuan email serta kredensial Telegram dan WhatsApp untuk feedback dan iklan diatur terpisah dari Kanal pengiriman OTP.</p>
        <SettingsForm action={saveDeliverySettings} key={JSON.stringify(delivery)}>
          <Card className="!p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-base font-semibold"><Mail size={16} aria-hidden="true" />Email admin</h2>
              <StatusBadge tone={notificationSmtp ? "green" : "gray"}>{notificationSmtp ? "SMTP terkonfigurasi" : "SMTP belum terkonfigurasi"}</StatusBadge>
            </div>
            <label className="block font-medium">Alamat email<input className={field} name="email" type="email" defaultValue={delivery.email} placeholder="Alamat admin bawaan jika kosong" /></label>
            <p className="mt-1.5 text-muted">Email notifikasi memakai SMTP bawaan server, yang juga menjadi cadangan SMTP OTP.</p>
          </Card>
          <Card className="!p-5">
            <h2 className="mb-4 flex items-center gap-2 text-base font-semibold"><Send size={16} aria-hidden="true" />Telegram</h2>
            <div className="grid gap-x-4 gap-y-4 sm:grid-cols-2">
              <label>ID chat<input className={field} name="telegramChat" defaultValue={delivery.telegramChat} /></label>
              <label>Token bot<input className={field} name="telegramToken" type="password" autoComplete="new-password" placeholder={delivery.telegramConfigured ? "Tersimpan" : undefined} /></label>
              {delivery.telegramConfigured && <label className="flex items-center gap-2"><input type="checkbox" name="clearTelegram" />Hapus token Telegram</label>}
            </div>
          </Card>
          <Card className="!p-5">
            <h2 className="mb-4 flex items-center gap-2 text-base font-semibold"><MessageCircle size={16} aria-hidden="true" />WhatsApp Cloud API</h2>
            <div className="grid gap-x-4 gap-y-4 sm:grid-cols-2">
              <label>Nomor admin (kode negara)<input className={field} name="whatsappPhone" defaultValue={delivery.whatsappPhone} /></label>
              <label>Phone Number ID<input className={field} name="whatsappSender" defaultValue={delivery.whatsappSender} /></label>
              <label>Nama template notifikasi<input className={field} name="whatsappTemplate" defaultValue={delivery.whatsappTemplate} /></label>
              <label>Access token<input className={field} name="whatsappToken" type="password" autoComplete="new-password" placeholder={delivery.whatsappConfigured ? "Tersimpan" : undefined} /></label>
              <p className="text-muted sm:col-span-2">Gunakan template berbahasa Indonesia yang disetujui Meta dengan satu parameter isi untuk tautan dashboard.</p>
              {delivery.whatsappConfigured && <label className="flex items-center gap-2"><input type="checkbox" name="clearWhatsApp" />Hapus token WhatsApp</label>}
            </div>
          </Card>
          {state.delivery === "saved" && <p role="status">Pengaturan notifikasi disimpan.</p>}
          {state.delivery === "error" && <p role="alert">Periksa format isian notifikasi.</p>}
        </SettingsForm>
      </section>,
      lab: practice && <section id="practice-settings" className="space-y-6">
        <SettingsForm action={managePracticeSettings} key={`${practice.enabled}:${practice.performanceEnabled}`}>
          <Card className="!p-5">
            <h2 className="mb-4 flex items-center gap-2 text-base font-semibold"><FlaskConical size={16} aria-hidden="true" />Lab Latihan</h2>
            <input type="hidden" name="intent" value="settings" />
            <label className="flex items-center justify-between gap-4">
              <span><span className="block font-medium">Lab Latihan</span><span className="block text-muted">Buka akses peserta ke halaman /latihan.</span></span>
              <input type="checkbox" role="switch" className={settingsSwitch} name="enabled" data-testid="settings-practice-enabled-checkbox" defaultChecked={practice.enabled} />
            </label>
            <label className="mt-4 flex items-center justify-between gap-4 border-t border-rule pt-4">
              <span><span className="block font-medium">Endpoint Performa</span><span className="block text-muted">Pengaturan endpoint untuk pengujian performa Lab.</span></span>
              <input type="checkbox" role="switch" className={settingsSwitch} name="performanceEnabled" data-testid="settings-practice-performance-checkbox" defaultChecked={practice.performanceEnabled} />
            </label>
          </Card>
        </SettingsForm>
        <Card className="space-y-3 border-[var(--color-danger)] !p-5">
          <h2 className="flex items-center gap-2 text-base font-semibold text-[var(--color-danger)]"><TriangleAlert size={16} aria-hidden="true" />Zona berbahaya</h2>
          <p className="text-sm text-muted">Reset ini berlaku untuk semua peserta, bukan hanya workspace Anda.</p>
          <GlobalPracticeReset />
        </Card>
        {state.practice && <p role={state.practice === "error" ? "alert" : "status"} data-testid="settings-practice-result-status">
          {state.practice === "reset" ? "Semua workspace telah direset." : state.practice === "saved" ? "Pengaturan lab disimpan." : "Pengaturan lab tidak valid."}
        </p>}
      </section>,
    }} />
  </Workspace>;
}
