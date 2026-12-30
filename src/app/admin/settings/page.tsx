import { IconInput, settingsGrid, settingsInput, settingsLabel } from "./settings-fields";
import { Globe, Mail, MessageCircle, Send } from "lucide-react";
import { creatorSocials } from "@/lib/admin-input";
import { SocialIcon } from "@/components/ui/social-icon";
import { Card } from "@/components/ui/surface";
import { submissionDeliverySettings } from "@/server/services/submission-delivery";
import { getSiteProfile } from "@/server/services/admin-workspace";
import { otpSettingsView } from "@/server/services/otp-settings";
import { readPracticeSettings } from "@/server/services/practice/workspace";
import { field } from "../client";
import { adminActor, adminToken, Workspace } from "../workspace";
import { GlobalPracticeReset } from "./practice-panel";
import { OtpSettingsPanel } from "./otp-panel";
import { managePracticeSettings, saveDeliverySettings, saveSettings } from "./actions";
import { Copy, DescriptionField, SettingsForm, SettingsSwitch, SettingsTabs } from "./settings-controls";

export const runtime = "nodejs";

const heading = "flex items-center gap-2 font-display text-lg font-bold";
const socialFields = {
  linkedin: "https://www.linkedin.com/in/nama",
  github: "https://github.com/nama",
  x: "https://x.com/nama",
  instagram: "https://www.instagram.com/nama",
  threads: "https://www.threads.com/@nama",
  youtube: "https://www.youtube.com/@nama",
  telegram: "https://t.me/nama",
  website: "https://example.com",
  email: "nama@example.com",
} as const;

export default async function Page({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string; delivery?: string; practice?: string }> }) {
  const actor = await adminActor("settings:manage");
  const state = await searchParams;
  const [info, delivery, otp, practice] = await Promise.all([getSiteProfile(), submissionDeliverySettings(),
    actor.isSuperAdmin ? otpSettingsView(await adminToken()) : null, actor.isSuperAdmin ? readPracticeSettings() : null]);

  const identity = <SettingsForm data-tour="settings-identity" action={saveSettings}>
    <Card className="grid gap-4 sm:p-5">
      <h2 className={heading}><Copy en="Blog identity">Identitas blog</Copy></h2>
      <label className="block"><span className={settingsLabel}><Copy en="Site title">Judul situs</Copy></span>
        <input className={settingsInput} name="title" defaultValue={info.title} required maxLength={100} />
      </label>
      <DescriptionField key={info.description} value={info.description} />
      <label className="block"><span className={settingsLabel}><Copy en="Portfolio">Portofolio</Copy></span>
        <input className={settingsInput} name="portfolio" type="url" defaultValue={info.portfolio} placeholder="https://example.com" />
      </label>
      <label className="block"><span className={settingsLabel}><Copy en="About this blog">Tentang blog ini</Copy></span>
        <textarea className={field + " block text-sm"} name="about" defaultValue={info.about} maxLength={3000} rows={5} aria-describedby="settings-about-hint" />
        <span id="settings-about-hint" className="mt-1 block text-sm text-muted"><Copy en="The first paragraph introduces the public About page.">Paragraf pertama tampil sebagai pengantar di halaman Tentang.</Copy></span>
      </label>
    </Card>
    <Card className="grid gap-4 sm:p-5">
      <h2 className={heading}><Copy en="Profile links">Tautan profil</Copy></h2>
      <div className={settingsGrid}>
        {(Object.keys(creatorSocials) as (keyof typeof creatorSocials)[]).map(key => {
          const icon = key === "email" ? <Mail /> : key === "website" ? <Globe /> : <SocialIcon name={key} />;
          return <label className="block min-w-0" key={key}>
            <span className={settingsLabel}>{key === "email" ? <Copy en="Public email">Email publik</Copy> : creatorSocials[key]}</span>
            <IconInput icon={icon} name={key} type={key === "email" ? "email" : "url"}
              maxLength={key === "email" ? 254 : 2048} defaultValue={info[key]} placeholder={socialFields[key]} aria-describedby={key === "email" ? "settings-public-email-hint" : undefined} />
            {key === "email" && <span id="settings-public-email-hint" className="mt-1.5 block text-sm text-muted"><Copy en="Shown as the public blog’s contact address.">Tampil sebagai alamat kontak di blog publik.</Copy></span>}
          </label>;
        })}
      </div>
    </Card>
    {state.saved && <p role="status"><Copy en="Settings saved.">Pengaturan disimpan.</Copy></p>}
    {state.error && <p role="alert"><Copy en="Check the title and links.">Periksa isian judul dan tautan.</Copy></p>}
  </SettingsForm>;

  const notifications = <SettingsForm action={saveDeliverySettings} data-tour="settings-delivery" id="submission-delivery">
    <p className="text-sm text-muted"><Copy en="These settings are for feedback and ad request notifications, not OTP. Email uses the server’s default SMTP, not the Channels tab’s OTP SMTP settings; Telegram and WhatsApp use the credentials below.">Isian ini untuk notifikasi feedback dan pengajuan iklan, bukan OTP. Email memakai SMTP bawaan server, bukan konfigurasi SMTP OTP di tab Kanal pengiriman; Telegram dan WhatsApp memakai kredensial di bawah ini.</Copy></p>
    <Card className="grid gap-4 sm:p-5">
      <h2 className={heading}><Mail aria-hidden size={16} /><Copy en="Admin email">Email admin</Copy></h2>
      <label className="block"><span className={settingsLabel}><Copy en="Recipient email">Email penerima</Copy></span>
        <input className={settingsInput} name="email" type="email" defaultValue={delivery.email} placeholder="admin@example.com" aria-describedby="settings-email-hint" />
        <span id="settings-email-hint" className="mt-1 block text-sm text-muted"><Copy en="Leave blank to use the default admin address.">Jika kosong, alamat admin bawaan digunakan.</Copy></span>
      </label>
    </Card>
    <Card className="grid gap-4 sm:p-5">
      <h2 className={heading}><Send aria-hidden size={16} />Telegram</h2>
      <div className={settingsGrid}>
        <label><span className={settingsLabel}>Chat ID</span><input className={settingsInput} name="telegramChat" defaultValue={delivery.telegramChat} /></label>
        <label><span className={settingsLabel}><Copy en="Bot token">Token bot</Copy></span><input className={settingsInput} name="telegramToken" type="password" autoComplete="new-password" placeholder={delivery.telegramConfigured ? "Tersimpan" : undefined} /></label>
      </div>
      {delivery.telegramConfigured && <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="clearTelegram" /><Copy en="Clear Telegram token">Hapus token Telegram</Copy></label>}
    </Card>
    <Card className="grid gap-4 sm:p-5">
      <h2 className={heading}><MessageCircle aria-hidden size={16} />WhatsApp Cloud API</h2>
      <div className={settingsGrid}>
        <label><span className={settingsLabel}><Copy en="Admin phone (country code)">Nomor admin (kode negara)</Copy></span><input className={settingsInput} name="whatsappPhone" type="tel" defaultValue={delivery.whatsappPhone} /></label>
        <label><span className={settingsLabel}>Phone Number ID</span><input className={settingsInput} name="whatsappSender" defaultValue={delivery.whatsappSender} /></label>
        <label><span className={settingsLabel}><Copy en="Notification template name">Nama template notifikasi</Copy></span><input className={settingsInput} name="whatsappTemplate" defaultValue={delivery.whatsappTemplate} aria-describedby="settings-template-hint" /></label>
        <label><span className={settingsLabel}>Access token</span><input className={settingsInput} name="whatsappToken" type="password" autoComplete="new-password" placeholder={delivery.whatsappConfigured ? "Tersimpan" : undefined} /></label>
      </div>
      <p id="settings-template-hint" className="text-sm text-muted"><Copy en="Use a Meta-approved Indonesian template with one body parameter for the dashboard link.">Gunakan template berbahasa Indonesia yang disetujui Meta dengan satu parameter isi untuk tautan dashboard.</Copy></p>
      {delivery.whatsappConfigured && <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="clearWhatsApp" /><Copy en="Clear WhatsApp token">Hapus token WhatsApp</Copy></label>}
    </Card>
    {state.delivery === "saved" && <p role="status"><Copy en="Notification settings saved.">Pengaturan notifikasi disimpan.</Copy></p>}
    {state.delivery === "error" && <p role="alert"><Copy en="Check the notification settings format.">Periksa format isian notifikasi.</Copy></p>}
  </SettingsForm>;

  const lab = practice && <div id="practice-settings" className="grid gap-6">
    <SettingsForm action={managePracticeSettings} saveTestId="settings-practice-save-button">
      <input type="hidden" name="intent" value="settings" />
      <Card className="grid gap-4 sm:p-5">
        <SettingsSwitch name="enabled" data-testid="settings-practice-enabled-checkbox" defaultChecked={practice.enabled}
          hint={<Copy en="Controls access to the public practice lab.">Mengatur akses ke halaman latihan publik.</Copy>}><Copy en="Practice Lab">Lab Latihan</Copy></SettingsSwitch>
        <div className="border-t border-rule pt-4">
          <SettingsSwitch name="performanceEnabled" data-testid="settings-practice-performance-checkbox" defaultChecked={practice.performanceEnabled}
            hint={<Copy en="Controls the endpoint used for performance exercises.">Mengatur ketersediaan endpoint untuk pengujian performa.</Copy>}><Copy en="Performance endpoint">Endpoint Performa</Copy></SettingsSwitch>
        </div>
      </Card>
    </SettingsForm>
    <GlobalPracticeReset />
    {state.practice && <p role={state.practice === "error" ? "alert" : "status"} data-testid="settings-practice-result-status">
      {state.practice === "reset" ? <Copy en="All workspaces were reset.">Semua workspace telah direset.</Copy>
        : state.practice === "saved" ? <Copy en="Lab settings saved.">Pengaturan lab disimpan.</Copy>
        : <Copy en="Invalid lab settings.">Pengaturan lab tidak valid.</Copy>}
    </p>}
  </div>;

  return <Workspace title="Pengaturan">
    <SettingsTabs identity={identity} channels={otp && <OtpSettingsPanel settings={otp} />} notifications={notifications} lab={lab} />
  </Workspace>;
}
