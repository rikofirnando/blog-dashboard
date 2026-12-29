"use client";

import { ChevronDown, LoaderCircle, Mail, MessageCircle, PlugZap, Save, Send, TriangleAlert } from "lucide-react";
import { SingleSelect } from "@/components/ui/single-select";
import { useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/surface";
import { formText, request } from "../client";
import { StatusBadge } from "../status-badge";
import { settingsButton, settingsField as field, settingsSwitch } from "./styles";

type View = {
  sandboxAvailable: boolean;
  sandbox: boolean;
  configured: Record<"email" | "whatsapp" | "telegram", boolean>;
  smtp?: { host: string; port: number; secure: boolean; from: string; user: string; saved: boolean };
  whatsapp?: { url: string; instance: string; provider: string; saved: boolean };
  telegramSaved: boolean;
};
type Channel = keyof View["configured"] | "sandbox";

const channels = {
  email: { label: "Email", icon: Mail },
  whatsapp: { label: "WhatsApp", icon: MessageCircle },
  telegram: { label: "Telegram", icon: Send },
} as const;

function ChannelStatus({ ready }: { ready: boolean }) {
  return <StatusBadge tone={ready ? "green" : "gray"}>{ready ? "Terkonfigurasi" : "Belum"}</StatusBadge>;
}

function ChannelCard({ title, ready, children }: { title: string; ready: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(!ready);
  return <Card className="!p-5">
    <details open={open} onToggle={event => setOpen(event.currentTarget.open)}>
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-lg font-semibold focus-visible:outline-focus [&::-webkit-details-marker]:hidden">
        <span>{title}</span>
        <span className="flex shrink-0 items-center gap-2">
          <ChannelStatus ready={ready} /><ChevronDown size={16} aria-hidden="true" className={open ? "rotate-180" : undefined} />
        </span>
      </summary>
      {children}
    </details>
  </Card>;
}

function ChannelFields({ connection, testing, actions, feedback }: { connection: ReactNode; testing: ReactNode; actions: ReactNode; feedback: ReactNode }) {
  return <div className="mt-4 grid gap-4 border-t border-rule pt-4 md:grid-cols-2">
    <div className="min-w-0 space-y-4 md:border-r md:border-rule md:pr-4">
      <h3 className="font-semibold">Koneksi</h3>
      {connection}
    </div>
    <div className="min-w-0 space-y-4 border-t border-rule pt-4 md:border-t-0 md:pt-0">
      <div><h3 className="font-semibold">Pengujian</h3><p className="mt-1 text-muted">Uji memakai pengaturan yang sudah disimpan.</p></div>
      {testing}
      <div className="flex flex-wrap gap-2">{actions}</div>
    </div>
    {feedback && <div className="md:col-span-2">{feedback}</div>}
  </div>;
}

export function OtpSettingsPanel({ settings }: { settings: View }) {
  const router = useRouter();
  const [pending, setPending] = useState<{ channel: Channel; action: string | null }>();
  const [result, setResult] = useState<{ ok: boolean; message: string; preview?: string; channel: Channel }>();
  const endpoint = "/api/admin/settings/otp";

  async function run(event: FormEvent<HTMLFormElement>, channel: Channel) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const action = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") ?? null;
    const values = Object.fromEntries(data);
    setPending({ channel, action });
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
      setPending(undefined);
    }
  }

  function feedback(channel: Channel) {
    return result?.channel === channel && <div className="text-sm" role={result.ok ? "status" : "alert"}>
      {result.message}
      {result.preview && <a className="ml-2 text-accent underline" href={result.preview} target="_blank" rel="noopener noreferrer">Pratinjau Ethereal</a>}
    </div>;
  }

  function actionButton(channel: Channel, label: string, action?: string, formNoValidate?: boolean) {
    const Icon = pending?.channel === channel && pending.action === (action ?? null)
      ? LoaderCircle : !action ? Save : action.startsWith("verify") ? PlugZap : Send;
    return <Button type="submit" className={settingsButton} variant={action ? "outline" : "default"}
      value={action} formNoValidate={formNoValidate} disabled={!!pending}>
      <Icon size={16} aria-hidden="true" className={Icon === LoaderCircle ? "motion-safe:animate-spin" : undefined} />{label}
    </Button>;
  }

  return <section data-tour="settings-otp" id="otp-delivery" className="space-y-6">
    <Card className="space-y-3 !p-5">
      <h2 className="text-base font-semibold">Status kanal OTP</h2>
      <ul className="grid gap-3 lg:grid-cols-3">
        {(Object.keys(channels) as (keyof typeof channels)[]).map(channel => {
          const { icon: Icon, label } = channels[channel];
          return <li key={channel} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rule px-3 py-2 text-sm">
            <span className="inline-flex items-center gap-2 font-medium"><Icon size={16} aria-hidden="true" />{label}</span>
            <ChannelStatus ready={settings.configured[channel]} />
          </li>;
        })}
      </ul>
    </Card>
    <ChannelCard title="Email SMTP" ready={settings.configured.email}>
      <form className="text-sm" onSubmit={event => void run(event, "email")}>
        <ChannelFields connection={<>
          <div className="grid gap-x-4 gap-y-4 sm:grid-cols-2">
            <label>Host SMTP<input className={field} name="host" placeholder="smtp.gmail.com" defaultValue={settings.smtp?.host} /></label>
            <label>Port<input className={field} name="port" type="number" min={1} max={65535} defaultValue={settings.smtp?.port ?? 587} /></label>
            <label>Alamat pengirim<input className={field} name="from" type="email" defaultValue={settings.smtp?.from} /></label>
            <label>Nama pengguna<input className={field} name="user" defaultValue={settings.smtp?.user} /></label>
          </div>
          <label className="block">Kata sandi SMTP<input className={field} type="password" name="password" autoComplete="new-password" placeholder={settings.smtp?.saved ? "Tersimpan" : undefined} /></label>
          <label className="flex items-center gap-2"><input className={settingsSwitch} role="switch" type="checkbox" name="secure" defaultChecked={settings.smtp?.secure} />TLS langsung (465)</label>
          <details><summary className="cursor-pointer text-accent">Petunjuk SMTP</summary><p className="text-muted">Untuk Gmail, gunakan App Password dan port 465 atau 587. Port 587 memakai STARTTLS.</p></details>
          {actionButton("email", "Simpan")}
        </>} testing={<label className="block">Email tujuan uji<input className={field} name="target" type="email" autoComplete="off" /></label>}
          actions={<>{actionButton("email", "Uji koneksi", "verify-smtp", true)}{actionButton("email", "Kirim uji", "send-email", true)}</>}
          feedback={feedback("email")} />
      </form>
    </ChannelCard>
    <ChannelCard title="WhatsApp Gateway" ready={settings.configured.whatsapp}>
      <form className="text-sm" onSubmit={event => void run(event, "whatsapp")}>
        <ChannelFields connection={<>
          <div>
            <label id="settings-provider-label" htmlFor="settings-provider">Provider</label>
            <SingleSelect id="settings-provider" aria-labelledby="settings-provider-label" variant="surface"
              className="mt-1.5 block min-w-0" triggerClassName={settingsButton} name="provider" defaultValue={settings.whatsapp?.provider ?? "waha"}>
              <option value="waha">WAHA</option><option value="evolution">Evolution API</option><option value="webhook">Webhook generik</option>
            </SingleSelect>
          </div>
          <label className="block">URL gateway<input className={field} type="url" name="url" defaultValue={settings.whatsapp?.url} /></label>
          <label className="block">Nama session / instance<input className={field} name="instance" defaultValue={settings.whatsapp?.instance} /></label>
          <label className="block">API key<input className={field} type="password" name="apiKey" autoComplete="new-password" placeholder={settings.whatsapp?.saved ? "Tersimpan" : undefined} /></label>
          <details><summary className="cursor-pointer text-accent">Petunjuk gateway</summary><p className="text-muted">Isi URL dasar untuk WAHA atau Evolution API. Untuk webhook generik, isi URL lengkap.</p></details>
          {actionButton("whatsapp", "Simpan")}
        </>} testing={<label className="block">Nomor tujuan uji<input className={field} name="target" type="tel" autoComplete="off" /></label>}
          actions={actionButton("whatsapp", "Kirim uji", "send-whatsapp", true)} feedback={feedback("whatsapp")} />
      </form>
    </ChannelCard>
    <ChannelCard title="Telegram" ready={settings.configured.telegram}>
      <form className="text-sm" onSubmit={event => void run(event, "telegram")}>
        <ChannelFields connection={<>
          <label className="block">Token bot<input className={field} type="password" name="token" autoComplete="new-password" placeholder={settings.telegramSaved ? "Tersimpan" : undefined} /></label>
          <details><summary className="cursor-pointer text-accent">Petunjuk Telegram</summary><p className="text-muted">Gunakan token BotFather. Penerima harus menekan Start pada bot dan mengisi Chat ID pribadi saat mendaftar.</p></details>
          {actionButton("telegram", "Simpan")}
        </>} testing={<label className="block">Chat ID tujuan uji<input className={field} name="target" inputMode="numeric"
          pattern="[1-9][0-9]{0,19}" autoComplete="off" /></label>}
          actions={<>{actionButton("telegram", "Uji token", "verify-telegram", true)}{actionButton("telegram", "Kirim uji", "send-telegram")}</>}
          feedback={feedback("telegram")} />
      </form>
    </ChannelCard>
    {settings.sandboxAvailable && <Card className="border-amber-600/50 !p-5">
      <form className="space-y-4 text-sm" onSubmit={event => void run(event, "sandbox")}>
        <label className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-2 text-base font-semibold">
            <TriangleAlert size={16} aria-hidden="true" className="shrink-0 text-amber-700 dark:text-amber-300" />Mode Sandbox OTP
          </span>
          <input name="enabled" type="checkbox" role="switch" className={settingsSwitch} defaultChecked={settings.sandbox} aria-describedby="settings-sandbox-warning" />
        </label>
        <p id="settings-sandbox-warning" className="text-muted">Kode OTP dicetak di log server. Jangan aktifkan di produksi.</p>
        {feedback("sandbox")}
        {actionButton("sandbox", "Simpan sandbox")}
      </form>
    </Card>}
  </section>;
}
