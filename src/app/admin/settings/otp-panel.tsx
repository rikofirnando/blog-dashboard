"use client";

import { SingleSelect } from "@/components/ui/single-select";
import { useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/surface";
import { field, formText, request } from "../client";
import { StatusBadge } from "../status-badge";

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
  return <Card className="space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">{title}</h3>
      <StatusBadge tone={ready ? "green" : "gray"}>{ready ? "Terkonfigurasi" : "Belum"}</StatusBadge>
    </div>
    {children}
  </Card>;
}

export function OtpSettingsPanel({ settings }: { settings: View }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string; preview?: string; channel: Channel }>();
  const endpoint = "/api/admin/settings/otp";

  async function run(event: FormEvent<HTMLFormElement>, channel: Channel) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const action = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value");
    const values = Object.fromEntries(data);
    setBusy(true);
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
      setBusy(false);
    }
  }

  function feedback(channel: Channel) {
    return result?.channel === channel && <div className="text-sm" role={result.ok ? "status" : "alert"}>
      {result.message}
      {result.preview && <a className="ml-2 text-accent underline" href={result.preview} target="_blank" rel="noopener noreferrer">Pratinjau Ethereal</a>}
    </div>;
  }

  return <section data-tour="settings-otp" id="otp-delivery" className="space-y-3">
    <h2 className="font-display text-xl font-bold">Kanal OTP</h2>
    <div className="grid gap-3 xl:grid-cols-3">
      <ChannelCard title="Email SMTP" ready={settings.configured.email}>
        <form className="grid gap-2 text-sm" onSubmit={(event) => void run(event, "email")}>
          <label>Host SMTP<input className={field} name="host" placeholder="smtp.gmail.com" defaultValue={settings.smtp?.host} /></label>
          <label>Port<input className={field} name="port" type="number" min={1} max={65535} defaultValue={settings.smtp?.port ?? 587} /></label>
          <label className="flex items-center gap-2"><input type="checkbox" name="secure" defaultChecked={settings.smtp?.secure} />TLS langsung (465)</label>
          <label>Alamat pengirim<input className={field} name="from" type="email" defaultValue={settings.smtp?.from} /></label>
          <label>Nama pengguna<input className={field} name="user" defaultValue={settings.smtp?.user} /></label>
          <label>Kata sandi SMTP<input className={field} type="password" name="password" autoComplete="new-password" placeholder={settings.smtp?.saved ? "Tersimpan" : undefined} /></label>
          <details><summary className="cursor-pointer text-accent">Petunjuk SMTP</summary><p className="text-muted">Untuk Gmail, gunakan App Password dan port 465 atau 587. Port 587 memakai STARTTLS. Isian uji memakai pengaturan tersimpan.</p></details>
          <label>Email tujuan uji<input className={field} name="target" type="email" autoComplete="off" /></label>
          {feedback("email")}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={busy}>Simpan</Button>
            <Button type="submit" disabled={busy} variant="outline" value="verify-smtp" formNoValidate>Uji Koneksi</Button>
            <Button type="submit" disabled={busy} variant="outline" value="send-email" formNoValidate>Kirim Email Uji</Button>
          </div>
        </form>
      </ChannelCard>
      <ChannelCard title="WhatsApp Gateway" ready={settings.configured.whatsapp}>
        <form className="grid gap-2 text-sm" onSubmit={(event) => void run(event, "whatsapp")}>
          <label>Provider<SingleSelect className="mt-1 block min-w-0" name="provider" defaultValue={settings.whatsapp?.provider ?? "waha"}>
            <option value="waha">WAHA</option><option value="evolution">Evolution API</option><option value="webhook">Webhook generik</option>
          </SingleSelect></label>
          <label>URL gateway<input className={field} type="url" name="url" defaultValue={settings.whatsapp?.url} /></label>
          <label>Nama session / instance<input className={field} name="instance" defaultValue={settings.whatsapp?.instance} /></label>
          <label>API key<input className={field} type="password" name="apiKey" autoComplete="new-password" placeholder={settings.whatsapp?.saved ? "Tersimpan" : undefined} /></label>
          <details><summary className="cursor-pointer text-accent">Petunjuk gateway</summary><p className="text-muted">Isi URL dasar untuk WAHA atau Evolution API. Untuk webhook generik, isi URL lengkap. Simpan pengaturan sebelum menguji.</p></details>
          <label>Nomor tujuan uji<input className={field} name="target" type="tel" autoComplete="off" /></label>
          {feedback("whatsapp")}
          <div className="flex flex-wrap gap-2"><Button type="submit" disabled={busy}>Simpan</Button>
            <Button type="submit" disabled={busy} variant="outline" value="send-whatsapp" formNoValidate>Kirim Pesan Uji</Button></div>
        </form>
      </ChannelCard>
      <ChannelCard title="Telegram" ready={settings.configured.telegram}>
        <form className="grid gap-2 text-sm" onSubmit={(event) => void run(event, "telegram")}>
          <label>Token bot<input className={field} type="password" name="token" autoComplete="new-password" placeholder={settings.telegramSaved ? "Tersimpan" : undefined} /></label>
          <details><summary className="cursor-pointer text-accent">Petunjuk Telegram</summary><p className="text-muted">Simpan token BotFather sebelum menguji. Penerima harus menekan Start pada bot dan mengisi Chat ID pribadi saat mendaftar.</p></details>
            <label>Chat ID tujuan uji<input className={field} name="target" inputMode="numeric"
            pattern="[1-9][0-9]{0,19}" autoComplete="off" /></label>
          {feedback("telegram")}
          <div className="flex flex-wrap gap-2"><Button type="submit" disabled={busy}>Simpan</Button>
            <Button type="submit" disabled={busy} variant="outline" value="verify-telegram" formNoValidate>Uji Token</Button>
            <Button type="submit" disabled={busy} variant="outline" value="send-telegram">Kirim Pesan Uji</Button></div>
        </form>
      </ChannelCard>
    </div>
    {settings.sandboxAvailable && <Card>
      <form className="space-y-2" onSubmit={(event) => void run(event, "sandbox")}>
        <label className="flex items-center gap-2 font-semibold"><input name="enabled" type="checkbox" defaultChecked={settings.sandbox} />Mode Sandbox OTP</label>
        <p className="text-sm text-muted">Untuk pengujian tertutup. Kode kanal yang belum dikonfigurasi dicetak di log server.</p>
        {feedback("sandbox")}
        <Button type="submit" disabled={busy}>Simpan sandbox</Button>
      </form>
    </Card>}
  </section>;
}
