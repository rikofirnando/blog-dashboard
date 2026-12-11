"use client";

import { useState, type FormEvent } from "react";
import { Icon } from "@/components/ui/icon";
import { Button } from "@/components/ui/button";
import { contribution, registrationPasswords } from "@/lib/modern-auth";
import { card, field, formText, request } from "../../admin/client";
import { AuthField } from "../auth-field";
import { CaptchaField } from "../captcha-field";

async function fingerprint() {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.font = "17px Arial";
    ctx.fillText("Blog Learn With Riko ☀", 6, 24);
  }
  const traits = JSON.stringify([navigator.userAgent, navigator.language, navigator.hardwareConcurrency,
    screen.width, screen.height, screen.colorDepth, Intl.DateTimeFormat().resolvedOptions().timeZone, canvas.toDataURL()]);
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(traits));
  return Array.from(new Uint8Array(bytes), (value) => value.toString(16).padStart(2, "0")).join("");
}

export function RegisterForm({ invite, telegram }: { invite?: string; telegram: boolean }) {
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const validPassword = registrationPasswords.safeParse({ password, confirmPassword }).success;
  const strength = Number(password.length >= 8) + Number(/\p{L}/u.test(password)) + Number(/\d/.test(password));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ready || busy || !validPassword) return;
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      await request("/api/auth/register", "POST", {
        ...Object.fromEntries(["firstName", "lastName", "email", "phone", "contribution", "reason", "website"]
          .map((key) => [key, formText(form, key)])),
        password, confirmPassword, telegramChatId: formText(form, "telegramChatId") || undefined,
        invite, fingerprint: await fingerprint(),
        captcha: { ticket: formText(form, "ticket"), answer: formText(form, "answer") },
      });
      setSubmitted(true);
    } catch (failure) {
      setError((failure as Error).message);
      setReady(false);
      setRevision((value) => value + 1);
    } finally { setBusy(false); }
  }

  if (submitted) return <section data-testid="register-pending-status" className={card} role="status">
    <h2 className="font-display text-xl font-bold">Menunggu persetujuan</h2>
    <p>Permintaan Anda telah diterima. Anda dapat masuk setelah Super Admin menyetujuinya.</p>
  </section>;

  return <form method="post" onSubmit={submit} aria-busy={busy} className="space-y-4">
    <div className="grid gap-3 sm:grid-cols-2">
      <AuthField label="Nama depan" icon="person" testId="register-first-name-input" name="firstName" autoComplete="given-name" maxLength={58} required />
      <AuthField label="Nama belakang" icon="person" testId="register-last-name-input" name="lastName" autoComplete="family-name" maxLength={58} required />
      <AuthField label="Email" icon="mail" testId="register-email-input" name="email" type="email" autoComplete="email" maxLength={254} required />
      <AuthField label="Nomor HP / WhatsApp" icon="phone" testId="register-phone-input" name="phone" type="tel" autoComplete="tel" placeholder="08… atau +628…" maxLength={32} required />
      <AuthField label="Kata Sandi" icon="lock" testId="register-password-input" name="password" type="password" autoComplete="new-password" minLength={8}
        maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} aria-describedby="password-strength" required />
      <AuthField label="Konfirmasi Kata Sandi" icon="lock" testId="register-confirm-password-input" name="confirmPassword" type="password" autoComplete="new-password"
        maxLength={128} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)}
        aria-invalid={!!confirmPassword && password !== confirmPassword} aria-describedby="password-match" required />
      <div className="sm:col-span-2 text-xs text-muted" id="password-strength" data-testid="register-password-strength-status">
        <meter className="mr-2 accent-accent" min={0} max={3} value={strength} aria-label="Syarat kata sandi yang terpenuhi" />
        Minimal 8 karakter, dengan huruf dan angka.
        {confirmPassword && <p id="password-match" data-testid="register-password-match-status" role="status">{password === confirmPassword ? "Kata sandi cocok." : "Kata sandi belum cocok."}</p>}
      </div>
      {telegram && <div className="sm:col-span-2">
        <AuthField label="Chat ID Telegram (opsional)" icon="person" testId="register-telegram-chat-id-input" name="telegramChatId" inputMode="numeric" maxLength={20}
          pattern="[1-9][0-9]{0,19}" aria-describedby="telegram-guide" />
        <p className="mt-1 text-xs text-muted" id="telegram-guide">Tekan Start di bot blog. Verifikasi email sebelum memakai Telegram untuk masuk.</p>
      </div>}
    </div>
    <label className="block">Peran atau minat kontribusi<span className="relative mt-1 block"><span className="pointer-events-none absolute left-3 top-3 text-muted"><Icon name="person" small /></span><select data-testid="register-contribution-select" name="contribution" className={field + " pl-9"}>
      {Object.entries(contribution).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
    </select></span></label>
    <label className="block">Alasan mendaftar<span className="relative mt-1 block"><span className="pointer-events-none absolute left-3 top-3 text-muted"><Icon name="edit" small /></span><textarea data-testid="register-reason-input" name="reason" className={field + " pl-9"} rows={3} minLength={4} maxLength={1000} required /></span></label>
    <label hidden aria-hidden="true">Website<input name="website" tabIndex={-1} autoComplete="off" /></label>
    <CaptchaField key={revision} onReady={setReady} />
    {error && <p data-testid="register-error-message" role="alert">{error}</p>}
    <Button data-testid="register-submit-button" type="submit" disabled={!ready || !validPassword || busy}>{busy ? "Mengirim…" : "Daftar Akun"}</Button>
  </form>;
}
