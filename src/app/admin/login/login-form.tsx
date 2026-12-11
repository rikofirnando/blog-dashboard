"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { CaptchaField } from "../../(account)/captcha-field";
import { AuthField, authCard } from "../../(account)/auth-field";
import { ApiError, card, formText, request } from "../client";

const methods = { emailOtp: "OTP email", phoneOtp: "OTP WhatsApp", telegramOtp: "OTP Telegram", authenticator: "Authenticator", password: "Email + kata sandi" } as const;
type Method = keyof typeof methods;
type Challenge = { stage: "verify" | "enroll"; challenge: string; secret?: string; uri?: string; qr?: string };
type Setup = Pick<Challenge, "secret" | "uri" | "qr">;

export function TotpInstructions({ secret, uri, qr }: Setup) {
  if (!secret) return null;
  return <div className="space-y-3 rounded-lg border border-rule bg-paper p-4 text-sm">
    <p>Pindai kode QR dengan aplikasi Authenticator, lalu masukkan kode enam digit pertama.</p>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    {qr && <img src={qr} width={224} height={224} alt="Kode QR penyiapan Authenticator" className="rounded-lg" />}
    <p>Kunci penyiapan <code className="break-all text-accent">{secret}</code></p>
    <div className="flex flex-wrap gap-3">
      <button type="button" className="text-accent underline" onClick={() => void navigator.clipboard.writeText(secret)}>Salin kunci</button>
      {uri && <a href={uri} className="text-accent underline">Buka aplikasi</a>}
    </div>
  </div>;
}

export function RecoveryCodes({ codes }: { codes: string[] }) {
  const text = codes.join("\n");
  return <section className="space-y-3 rounded-lg border border-rule bg-paper p-4">
    <h2 className="font-semibold">Kode pemulihan</h2>
    <p className="text-sm text-muted">Simpan di tempat aman. Setiap kode dapat digunakan sekali.</p>
    <ul className="grid grid-cols-2 gap-1 font-mono text-sm">{codes.map((code) => <li key={code}>{code}</li>)}</ul>
    <div className="flex flex-wrap gap-3">
      <button type="button" className="text-accent underline" onClick={() => void navigator.clipboard.writeText(text)}>Salin kode</button>
      <a className="text-accent underline" download="kode-pemulihan-blog.txt" href={"data:text/plain;charset=utf-8," + encodeURIComponent(text)}>Unduh kode</a>
    </div>
  </section>;
}

export function LoginForm({ options, preferEmail }: { options: Record<Method, boolean>; preferEmail: boolean }) {
  // Password sign-in remains available to the owner even when disabled for other accounts.
  const [method, setMethod] = useState<Method>(options.emailOtp && preferEmail ? "emailOtp" : "password");
  const [challenge, setChallenge] = useState<Challenge>();
  const [sent, setSent] = useState(false);
  const [deliveryCheck, setDeliveryCheck] = useState(0);
  const [identity, setIdentity] = useState("");
  const [ready, setReady] = useState(false);
  const [revision, setRevision] = useState(0);
  const [codes, setCodes] = useState<string[]>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [retryAt, setRetryAt] = useState(0);
  const [remaining, setRemaining] = useState(0);
  const otp = method === "emailOtp" || method === "phoneOtp" || method === "telegramOtp";

  useEffect(() => {
    if (!retryAt) return;
    const timer = window.setInterval(() => {
      setRemaining(Math.max(0, Math.ceil((retryAt - Date.now()) / 1000)));
      if (Date.now() >= retryAt) window.clearInterval(timer);
    }, 250);
    return () => window.clearInterval(timer);
  }, [retryAt]);

  useEffect(() => {
    if (!sent || challenge || !deliveryCheck) return;
    const channel = method === "emailOtp" ? "email" : method === "phoneOtp" ? "whatsapp" : "telegram";
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch("/api/auth/otp?channel=" + channel, { signal: controller.signal, cache: "no-store" });
        if (response.ok && (await response.json()).deliveryIssue && !controller.signal.aborted) {
          setError("Sebagian pengiriman di kanal ini gagal dalam 15 menit terakhir. Jika kode belum tiba, coba kanal lain atau hubungi admin.");
        }
      } catch { /* The participant can still verify a received code. */ }
    }, 11_000);
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [sent, challenge, method, deliveryCheck]);

  function countdown(seconds: number) {
    setRemaining(seconds);
    setRetryAt(Date.now() + seconds * 1000);
  }

  function select(value: Method) {
    setMethod(value);
    setSent(false);
    setRemaining(0);
    setRetryAt(0);
    setChallenge(undefined);
    setIdentity("");
    setError("");
    setReady(false);
    setRevision((state) => state + 1);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const resend = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "resend";
    const captcha = { ticket: formText(form, "ticket"), answer: formText(form, "answer") };
    const code = formText(form, "code").trim();
    try {
      if (challenge) {
        const result = await request<{ recoveryCodes?: string[] }>("/api/auth/2fa/verify", "POST", { challenge: challenge.challenge, code });
        if (result.recoveryCodes) { setCodes(result.recoveryCodes); return; }
      } else {
        const result = await request<Challenge | { stage: "complete" } | { stage: "sent"; retryAfterSeconds: number }>(
          otp ? "/api/auth/otp" : method === "password" ? "/api/auth/login" : "/api/auth/authenticator", "POST",
          otp ? { method, [method === "phoneOtp" ? "phone" : "email"]: identity, captcha, code: sent && !resend ? code : undefined } :
            method === "password" ? { email: identity, password: formText(form, "password"), captcha } : { identifier: identity, code, captcha },
        );
        if (result.stage === "sent") { setSent(true); setDeliveryCheck((value) => value + 1); countdown(result.retryAfterSeconds); return; }
        if ("challenge" in result) { setChallenge(result); return; }
      }
      window.location.replace("/admin/profile");
    } catch (failure) {
      if (failure instanceof ApiError && failure.retryAfterSeconds) countdown(failure.retryAfterSeconds);
      setError((failure as Error).message);
    } finally {
      if (!challenge) {
        setReady(false);
        setRevision((value) => value + 1);
      }
      setBusy(false);
    }
  }

  if (codes) return <div className={card}>
    <RecoveryCodes codes={codes} />
    <Button onClick={() => window.location.replace("/admin/profile")}>Lanjut ke dashboard</Button>
  </div>;

  const numericCode = challenge?.stage === "enroll" || otp && !challenge;
  const codeInput = <AuthField label={numericCode ? "Kode 6 digit" : "Kode Authenticator atau kode pemulihan"}
    icon="lock" name="code" autoComplete="one-time-code" inputMode={numericCode ? "numeric" : undefined} maxLength={32} required />;

  return <div className={authCard}>
    {!challenge && <div role="group" aria-label="Metode masuk" className="flex flex-wrap gap-2">
      {(Object.keys(methods) as Method[]).filter((value) => options[value] || value === "password").map((value) =>
        <Button key={value} variant={method === value ? "default" : "outline"} onClick={() => select(value)}
          disabled={busy} className="motion-safe:transition-colors" aria-pressed={method === value}>{value === "password" && !options.password ? "Kata sandi Super Admin" : methods[value]}</Button>)}
    </div>}
    <form key={challenge?.challenge ?? method} method="post" onSubmit={submit} className="space-y-4">
      {challenge ? <>
        <TotpInstructions {...challenge} />
        {codeInput}
      </> : <>
        <AuthField label={method === "phoneOtp" ? "Nomor HP / WhatsApp" : method === "authenticator" ? "Email atau nomor HP" : "Email"}
          icon={method === "phoneOtp" ? "phone" : "mail"} name="identity" value={identity} onChange={(event) => setIdentity(event.target.value)}
          type={method === "phoneOtp" ? "tel" : method === "authenticator" ? "text" : "email"} readOnly={sent} autoComplete="username" required />
        {method === "password" && <AuthField label="Kata sandi" icon="lock" name="password" type="password" autoComplete="current-password" required />}
        {method === "telegramOtp" && <p className="text-sm text-muted">Tekan Start di bot blog. Jika pesan belum sampai, coba metode masuk lain.</p>}
        {sent && <p role="status" className="text-sm text-muted">Jika akun memenuhi syarat, kode berlaku 5 menit. Jika kode belum tiba, coba kanal lain atau hubungi admin.</p>}
        {(sent || method === "authenticator") && codeInput}
        <CaptchaField key={revision} onReady={setReady} />
      </>}
      {error && <p role="alert">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={busy || (!challenge && !ready) || (otp && !sent && !challenge && remaining > 0)}>{busy ? "Memproses…" : challenge || sent ? "Verifikasi kode" :
          otp ? remaining ? `Kirim kode dalam ${remaining} dtk` : "Kirim kode OTP" : "Masuk"}</Button>
        {sent && !challenge && <Button type="submit" value="resend" variant="outline" formNoValidate
          disabled={busy || !ready || remaining > 0}>{remaining ? `Kirim ulang dalam ${remaining} dtk` : "Kirim ulang"}</Button>}
        {(challenge || sent) && <Button variant="outline" disabled={busy} onClick={() => select(method)}>Mulai ulang</Button>}
      </div>
    </form>
  </div>;
}
