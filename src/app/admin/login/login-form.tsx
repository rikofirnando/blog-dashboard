"use client";

import { useState, type FormEvent } from "react";
import { button, card, field, formText, request } from "../client";

type Challenge = { stage: "verify" | "enroll"; challenge: string; secret?: string; uri?: string };
type Setup = Pick<Challenge, "secret" | "uri">;

export function TotpInstructions({ secret, uri }: Setup) {
  if (!secret) return null;
  return <div className="space-y-2">
    <p>Tambahkan akun TOTP di aplikasi autentikator, lalu masukkan kode enam digit.</p>
    <p>Kunci penyiapan <code className="break-all text-accent">{secret}</code></p>
    {uri && <a href={uri} className="text-accent underline">Buka di aplikasi autentikator</a>}
  </div>;
}

export function LoginForm() {
  const [challenge, setChallenge] = useState<Challenge>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    try {
      if (challenge) {
        await request("/api/auth/2fa/verify", "POST", { challenge: challenge.challenge, code: formText(form, "code") });
      } else {
        const response = await request<Challenge | { stage: "complete" }>("/api/auth/login", "POST", {
          email: formText(form, "email"), password: formText(form, "password"),
        });
        if (response.stage !== "complete") {
          setChallenge(response);
          return;
        }
      }
      window.location.replace("/admin/profile");
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return <form method="post" key={challenge?.challenge ?? "login"} onSubmit={submit} className={`${card} max-w-md`}>
    {challenge ? <>
      <TotpInstructions {...challenge} />
      <label className="block">Kode autentikator<input className={field} name="code" autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" required /></label>
    </> : <>
      <label className="block">Email<input className={field} name="email" type="email" autoComplete="username" required /></label>
      <label className="block">Kata sandi<input className={field} name="password" type="password" autoComplete="current-password" required /></label>
    </>}
    {error && <p role="alert">{error}</p>}
    <div className="flex flex-wrap gap-3">
      <button className={button} disabled={busy}>{challenge ? "Verifikasi" : "Masuk"}</button>
      {challenge && <button type="button" className={button} disabled={busy} onClick={() => { setChallenge(undefined); setError(""); }}>Mulai ulang</button>}
    </div>
  </form>;
}
