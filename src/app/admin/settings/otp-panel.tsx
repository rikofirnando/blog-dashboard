"use client";

import { settingsGrid, settingsInput, settingsLabel } from "./settings-fields";
import { SingleSelect } from "@/components/ui/single-select";
import { useId, useState, type ComponentProps, type FormEvent, type ReactNode } from "react";
import { ChevronDown, LoaderCircle, Mail, MessageCircle, PlugZap, Save, Send, TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/surface";
import { formText, request } from "../client";
import { StatusBadge } from "../status-badge";
import { control, Copy, SettingsSwitch } from "./settings-controls";

type View = {
  sandboxAvailable: boolean;
  sandbox: boolean;
  configured: Record<"email" | "whatsapp" | "telegram", boolean>;
  smtp?: { host: string; port: number; secure: boolean; from: string; user: string; saved: boolean };
  whatsapp?: { url: string; instance: string; provider: string; saved: boolean };
  telegramSaved: boolean;
};
type Channel = keyof View["configured"] | "sandbox";

function ChannelCard({ title, ready, children }: { title: string; ready: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(!ready);
  const id = useId();
  return <Card className="min-w-0 sm:p-5">
    <h3>
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}
        className="flex h-10 w-full items-center justify-between gap-2 rounded-lg text-left text-sm font-semibold focus-visible:outline-focus">
        <ChevronDown size={16} aria-hidden className={open ? "shrink-0 rotate-180" : "shrink-0"} />{title}
        <span className="ml-auto"><ChannelStatus ready={ready} /></span>
      </button>
    </h3>
    <div id={id} hidden={!open} className="mt-4">
      {children}
    </div>
  </Card>;
}

function ChannelStatus({ ready }: { ready: boolean }) {
  return <StatusBadge tone={ready ? "green" : "gray"}>{ready
    ? <Copy en="Configured">Terkonfigurasi</Copy> : <Copy en="Not configured">Belum</Copy>}</StatusBadge>;
}

function ChannelField({ label, ...props }: ComponentProps<"input"> & { label: ReactNode }) {
  return <label className="block min-w-0"><span className={settingsLabel}>{label}</span><input className={settingsInput} {...props} /></label>;
}

const channelLayout = "grid min-w-0 gap-4 lg:grid-cols-2";
const testing = "grid min-w-0 content-start gap-4 border-t border-rule pt-4 lg:border-l lg:border-t-0 lg:pl-4 lg:pt-0";
const channelSummary = [
  ["email", "Email", Mail],
  ["whatsapp", "WhatsApp", MessageCircle],
  ["telegram", "Telegram", Send],
] as const;

export function OtpSettingsPanel({ settings }: { settings: View }) {
  const router = useRouter();
  const [busy, setBusy] = useState<{ channel: Channel; action: string | null | undefined }>();
  const [result, setResult] = useState<{ ok: boolean; message: string; preview?: string; channel: Channel }>();
  const endpoint = "/api/admin/settings/otp";

  async function run(event: FormEvent<HTMLFormElement>, channel: Channel) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const action = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value");
    const values = Object.fromEntries(data);
    setBusy({ channel, action });
    setResult(undefined);
    try {
      if (action) {
        const response = await request<{ ok: boolean; preview?: string }>(endpoint, "POST", { action, target: formText(data, "target") });
        setResult({ ...response, channel, message: response.ok ? "Uji berhasil." : "Uji gagal. Periksa pengaturan dan akses kanal." });
      } else {
        await request(endpoint, "PATCH", { ...values, channel, secure: data.has("secure"), enabled: data.has("enabled") });
        form.querySelectorAll<HTMLInputElement>('input[type="password"]').forEach((input) => { input.value = ""; });
        setResult({ ok: true, channel, message: "Pengaturan disimpan." });
        router.refresh();
      }
    } catch (error) {
      setResult({ ok: false, channel, message: (error as Error).message });
    } finally {
      setBusy(undefined);
    }
  }

  function feedback(channel: Channel) {
    return result?.channel === channel && <div className="text-sm" role={result.ok ? "status" : "alert"}>
      {result.message}
      {result.preview && <a className="ml-2 text-accent underline" href={result.preview} target="_blank" rel="noopener noreferrer">Pratinjau Ethereal</a>}
    </div>;
  }

  function actionButton(channel: Channel, label: ReactNode, value?: string, formNoValidate?: boolean) {
    const Icon = busy && busy.channel === channel && (busy.action ?? undefined) === value ? LoaderCircle
      : !value ? Save : value.startsWith("verify-") ? PlugZap : Send;
    return <Button className={control} type="submit" disabled={!!busy} variant={value ? "outline" : "default"}
      value={value} formNoValidate={formNoValidate}>
      <Icon aria-hidden size={16} className={Icon === LoaderCircle ? "motion-safe:animate-spin" : undefined} />{label}
    </Button>;
  }

  const saveLabel = <Copy en="Save">Simpan</Copy>;
  const sendLabel = <Copy en="Send test">Kirim uji</Copy>;
  const connectionTitle = <h4 className="text-sm font-semibold"><Copy en="Connection">Koneksi</Copy></h4>;
  const testingTitle = <h4 className="text-sm font-semibold"><Copy en="Testing">Pengujian</Copy></h4>;
  const stored = (saved?: boolean) => saved ? "Tersimpan" : undefined;

  return <section data-tour="settings-otp" id="otp-delivery" data-settings-pending={!!busy} className="grid min-w-0 gap-6">
    <Card className="grid gap-4 sm:p-5">
      <h2 className="font-display text-lg font-bold"><Copy en="Delivery channel status">Status kanal pengiriman</Copy></h2>
      <ul className="grid min-w-0 gap-2 sm:grid-cols-3">
        {channelSummary.map(([channel, label, Icon]) => <li key={channel} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rule px-3 py-2 text-sm">
          <span className="flex items-center gap-2 font-medium"><Icon aria-hidden size={16} />{label}</span>
          <ChannelStatus ready={settings.configured[channel]} />
        </li>)}
      </ul>
    </Card>
    <ChannelCard title="Email SMTP" ready={settings.configured.email}>
      <form className={channelLayout} onSubmit={(event) => void run(event, "email")}>
        <div className="grid min-w-0 content-start gap-4">
          {connectionTitle}
          <div className={settingsGrid}>
            <ChannelField label="Host SMTP" name="host" placeholder="smtp.gmail.com" defaultValue={settings.smtp?.host} />
            <ChannelField label="Port" name="port" type="number" min={1} max={65535} defaultValue={settings.smtp?.port ?? 587} />
            <ChannelField label={<Copy en="Sender address">Alamat pengirim</Copy>} name="from" type="email" defaultValue={settings.smtp?.from} />
            <ChannelField label={<Copy en="Username">Nama pengguna</Copy>} name="user" defaultValue={settings.smtp?.user} />
          </div>
          <ChannelField label={<Copy en="SMTP password">Kata sandi SMTP</Copy>} type="password" name="password" autoComplete="new-password" placeholder={stored(settings.smtp?.saved)} />
          <SettingsSwitch name="secure" defaultChecked={settings.smtp?.secure}><Copy en="Direct TLS (465)">TLS langsung (465)</Copy></SettingsSwitch>
          <details className="text-sm"><summary className="cursor-pointer text-accent"><Copy en="SMTP instructions">Petunjuk SMTP</Copy></summary>
            <p className="mt-1 text-muted"><Copy en="For Gmail, use an App Password and port 465 or 587. Port 587 uses STARTTLS. Tests use saved settings.">Untuk Gmail, gunakan App Password dan port 465 atau 587. Port 587 memakai STARTTLS. Isian uji memakai pengaturan tersimpan.</Copy></p></details>
          <div>{actionButton("email", saveLabel)}</div>
        </div>
        <div className={testing}>
          {testingTitle}
          <ChannelField label={<Copy en="Test recipient email">Email tujuan uji</Copy>} name="target" type="email" autoComplete="off" />
          <div className="flex flex-wrap gap-2">
            {actionButton("email", <Copy en="Test connection">Uji koneksi</Copy>, "verify-smtp", true)}
            {actionButton("email", sendLabel, "send-email", true)}
          </div>
          {feedback("email")}
        </div>
      </form>
    </ChannelCard>
    <ChannelCard title="WhatsApp Gateway" ready={settings.configured.whatsapp}>
      <form className={channelLayout} onSubmit={(event) => void run(event, "whatsapp")}>
        <div className="grid min-w-0 content-start gap-4">
          {connectionTitle}
          <div>
            <label className={settingsLabel} htmlFor="settings-otp-provider">Provider</label>
            <SingleSelect id="settings-otp-provider" className="block min-w-0" variant="surface" triggerClassName={control + " w-full"}
              name="provider" defaultValue={settings.whatsapp?.provider ?? "waha"}>
              <option value="waha">WAHA</option><option value="evolution">Evolution API</option><option value="webhook">Webhook generik</option>
            </SingleSelect>
          </div>
          <ChannelField label="URL gateway" type="url" name="url" defaultValue={settings.whatsapp?.url} />
          <ChannelField label={<Copy en="Session / instance name">Nama session / instance</Copy>} name="instance" defaultValue={settings.whatsapp?.instance} />
          <ChannelField label="API key" type="password" name="apiKey" autoComplete="new-password" placeholder={stored(settings.whatsapp?.saved)} />
          <details className="text-sm"><summary className="cursor-pointer text-accent"><Copy en="Gateway instructions">Petunjuk gateway</Copy></summary>
            <p className="mt-1 text-muted"><Copy en="Enter the base URL for WAHA or Evolution API, or the full URL for a generic webhook. Save before testing.">Isi URL dasar untuk WAHA atau Evolution API. Untuk webhook generik, isi URL lengkap. Simpan pengaturan sebelum menguji.</Copy></p></details>
          <div>{actionButton("whatsapp", saveLabel)}</div>
        </div>
        <div className={testing}>
          {testingTitle}
          <ChannelField label={<Copy en="Test recipient number">Nomor tujuan uji</Copy>} name="target" type="tel" autoComplete="off" />
          <div>{actionButton("whatsapp", sendLabel, "send-whatsapp", true)}</div>
          {feedback("whatsapp")}
        </div>
      </form>
    </ChannelCard>
    <ChannelCard title="Telegram" ready={settings.configured.telegram}>
      <form className={channelLayout} onSubmit={(event) => void run(event, "telegram")}>
        <div className="grid min-w-0 content-start gap-4">
          {connectionTitle}
          <ChannelField label={<Copy en="Bot token">Token bot</Copy>} type="password" name="token" autoComplete="new-password" placeholder={stored(settings.telegramSaved)} />
          <details className="text-sm"><summary className="cursor-pointer text-accent"><Copy en="Telegram instructions">Petunjuk Telegram</Copy></summary>
            <p className="mt-1 text-muted"><Copy en="Save the BotFather token before testing. Recipients must press Start in the bot and enter their personal Chat ID during registration.">Simpan token BotFather sebelum menguji. Penerima harus menekan Start pada bot dan mengisi Chat ID pribadi saat mendaftar.</Copy></p></details>
          <div>{actionButton("telegram", saveLabel)}</div>
        </div>
        <div className={testing}>
          {testingTitle}
          <ChannelField label={<Copy en="Test recipient Chat ID">Chat ID tujuan uji</Copy>} name="target" inputMode="numeric" pattern="[1-9][0-9]{0,19}" autoComplete="off" />
          <div className="flex flex-wrap gap-2">
            {actionButton("telegram", <Copy en="Test token">Uji token</Copy>, "verify-telegram", true)}
            {actionButton("telegram", sendLabel, "send-telegram")}
          </div>
          {feedback("telegram")}
        </div>
      </form>
    </ChannelCard>
    {settings.sandboxAvailable && <Card className="border-amber-600/50 sm:p-5">
      <form className="grid gap-4" onSubmit={(event) => void run(event, "sandbox")}>
        <div className="flex gap-2">
          <TriangleAlert aria-hidden size={16} className="mt-0.5 shrink-0 text-amber-700 dark:text-amber-400" />
          <div className="min-w-0 flex-1">
            <SettingsSwitch name="enabled" defaultChecked={settings.sandbox}
              hint={<Copy en="OTP codes for unconfigured channels are printed in server logs. Do not enable in production.">Kode OTP untuk kanal yang belum dikonfigurasi dicetak di log server. Jangan aktifkan di produksi.</Copy>}>Mode Sandbox OTP</SettingsSwitch>
          </div>
        </div>
        {feedback("sandbox")}
        <div>{actionButton("sandbox", <Copy en="Save sandbox">Simpan sandbox</Copy>)}</div>
      </form>
    </Card>}
  </section>;
}
