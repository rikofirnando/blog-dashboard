"use client";

import { useState, type FormEvent } from "react";
import { button, card, field, formText, request } from "./client";

export function LinkForm({ token, endpoint }: { token: string; endpoint: "invite" | "reset-password" }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const password = formText(form, "password");
    if (password !== formText(form, "confirm")) {
      setError("Konfirmasi kata sandi tidak cocok.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await request(`/api/auth/${endpoint}`, "POST", { token, password });
      window.location.replace("/admin/login");
    } catch (error) {
      setError((error as Error).message);
      setBusy(false);
    }
  }

  return <form method="post" onSubmit={submit} className={`${card} max-w-md`}>
    <p>Gunakan minimal 12 karakter.</p>
    <label className="block">Kata sandi baru<input className={field} name="password" type="password" autoComplete="new-password" minLength={12} maxLength={128} required /></label>
    <label className="block">Konfirmasi kata sandi<input className={field} name="confirm" type="password" autoComplete="new-password" minLength={12} maxLength={128} required /></label>
    {error && <p role="alert">{error}</p>}
    <button className={button} disabled={busy}>Simpan kata sandi</button>
  </form>;
}
