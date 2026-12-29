"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Avatar } from "../avatar";
import { EditProfileModal, type EditableProfile } from "./edit-modal";
import { RecoveryCodes, TotpInstructions } from "../login/login-form";
import { button, card, dateLabel, field, formText, request } from "../client";

type User = EditableProfile & {
  email: string; hasPassword: boolean; isSuperAdmin: boolean; totpEnabled: boolean; createdAt: string; socialUrl: string | null;
};
type Session = { id: string; createdAt: string; expiresAt: string; ipHash: string | null; userAgent: string | null };
type Profile = Pick<User, "totpEnabled"> & { sessions: Session[]; currentSession: string };
type Setup = { challenge: string; secret: string; uri: string; qr: string };

export function ProfileForm({ initial, role, children }:
  { initial: User; role: string; children: React.ReactNode }) {
  const editButtonId = useId();
  const [editing, setEditing] = useState(false);
  const [profile, setProfile] = useState<Profile>();
  const [setup, setSetup] = useState<Setup>();
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>();
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const user = { ...initial, totpEnabled: profile?.totpEnabled ?? initial.totpEnabled };
  const links = [
    ["LinkedIn", user.linkedin], ["Instagram", user.instagram], ["Twitter / X", user.twitter],
    ["Website", user.website], ["Media sosial", user.socialUrl],
  ].filter(([, url]) => !!url);

  useEffect(() => {
    let live = true;
    request<Profile>("/api/auth/profile")
      .then((data) => { if (live) setProfile(data); })
      .catch((error) => { if (live) setError(error.message); });
    return () => { live = false; };
  }, []);

  function closeEditor() {
    setEditing(false);
    setError("");
    requestAnimationFrame(() => document.getElementById(editButtonId)?.focus());
  }

  async function save(data: Record<string, unknown>, form?: HTMLFormElement) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await request<Setup | { ok: true; logout?: boolean; recoveryCodes?: string[] }>("/api/auth/profile", "PATCH", data);
      form?.reset();
      if ("challenge" in response) {
        setSetup(response);
        return;
      }
      if (response.logout) {
        window.location.replace("/admin/login");
        return;
      }
      setSetup(undefined);
      if (response.recoveryCodes) setRecoveryCodes(response.recoveryCodes);
      setProfile(await request<Profile>("/api/auth/profile"));
      setMessage("Perubahan disimpan.");
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function submit(action: string, fields: string[]) {
    return (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      void save({ action, ...Object.fromEntries(fields.map((key) => [key, formText(form, key) || undefined])),
        ...(action === "confirm-2fa" ? { challenge: setup?.challenge } : {}) }, event.currentTarget);
    };
  }

  return <>
    <div className="min-w-0 space-y-5">
      {!editing && error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
      <section className={card + " text-center"}>
        <Avatar name={user.name} url={user.avatarUrl} className="mx-auto size-24 text-2xl" />
        <div className="space-y-1">
          <h2 className="break-words font-display text-2xl font-bold">{user.name}</h2>
          <p className="font-semibold text-accent">{role}</p>
          <p className="text-sm text-muted">Bergabung {new Intl.DateTimeFormat("id-ID", {
            dateStyle: "long", timeZone: "Asia/Jakarta",
          }).format(new Date(user.createdAt))}</p>
        </div>
        <Button data-tour="profile-edit" id={editButtonId} variant="outline" className="rounded-full" onClick={() => {
          setError("");
          setMessage("");
          setEditing(true);
        }}><Icon name="edit" />Edit Profil</Button>
      </section>
      <section className={card + " divide-y divide-rule"}>
        <div><h2 className="text-xs font-bold tracking-wider text-accent">ABOUT</h2>
          <p className="mt-2 whitespace-pre-wrap break-words text-sm text-muted">{user.bio || "Belum ada bio."}</p>
        </div>
        <div className="pt-4"><h2 className="text-xs font-bold tracking-wider text-accent">LINKS</h2>
          <div className="mt-2 flex flex-wrap gap-2 text-sm">
            {links.map(([label, url]) => <a key={label} className="text-accent underline" href={url!} target="_blank" rel="noreferrer">{label}</a>)}
            {!links.length && <p className="text-muted">Belum ada tautan.</p>}
          </div>
        </div>
        <div className="pt-4"><h2 className="text-xs font-bold tracking-wider text-accent">SKILLS</h2>
          {user.skills.length ? <ul className="mt-2 flex flex-wrap gap-1.5">
            {user.skills.map((skill) => <li key={skill} className="break-all rounded-full border border-rule bg-paper px-2.5 py-1 text-xs">{skill}</li>)}
          </ul> : <p className="mt-2 text-sm text-muted">Belum ada keahlian.</p>}
        </div>
      </section>
      {editing && <EditProfileModal user={user} close={closeEditor} saved={() => setMessage("Perubahan disimpan.")} />}
    </div>
    {children}
    <div className="min-w-0 space-y-5 lg:col-start-1">
      <section data-tour="profile-security" className={card} aria-label="Autentikasi dua faktor">
        <h2 className="text-xl font-bold">Keamanan 2FA Authenticator</h2>
        {user.isSuperAdmin ? <p>Aktif dan wajib untuk Super Admin.</p> : setup ? <form method="post" className="space-y-3" onSubmit={submit("confirm-2fa", ["code"])}>
          <TotpInstructions {...setup} />
          <label className="block">Kode autentikator<input className={field} name="code" autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" required /></label>
          <button className={button} disabled={busy}>Aktifkan 2FA</button>
        </form> : <form method="post" className="space-y-3" onSubmit={submit(user.totpEnabled ? "disable-2fa" : "start-2fa", user.totpEnabled ? ["currentPassword", "code"] : ["currentPassword"])}>
          {user.hasPassword ? <label className="block">Kata sandi saat ini<input className={field} type="password" name="currentPassword" autoComplete="current-password" required /></label> :
            <p className="text-sm text-muted">Masuk ulang dengan OTP sebelum mengubah 2FA.</p>}
          {user.totpEnabled && <label className="block">Kode autentikator<input className={field} name="code" autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" required /></label>}
          <button className={button} disabled={busy}>{user.totpEnabled ? "Nonaktifkan 2FA" : "Siapkan 2FA"}</button>
        </form>}
        {recoveryCodes && <RecoveryCodes codes={recoveryCodes} />}
        {user.totpEnabled && <details className="border-t border-rule pt-3">
          <summary className="cursor-pointer font-semibold">Buat ulang kode pemulihan</summary>
          <form className="mt-3 space-y-3" method="post" onSubmit={submit("recovery-codes", ["code"])}>
            <p className="text-sm text-muted">Kode sebelumnya akan kedaluwarsa.</p>
            <label className="block">Kode Authenticator<input className={field} name="code" autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" required /></label>
            <button className={button} disabled={busy}>Buat 8 kode baru</button>
          </form>
        </details>}
      </section>
      {!user.hasPassword && <section className={card}>
        <h2 className="text-xl font-bold">Kata sandi</h2>
        <p className="text-sm text-muted">Atur kata sandi dalam 10 menit setelah masuk.</p>
        <form method="post" className="space-y-3" onSubmit={submit("password", ["password"])}>
          <label className="block">Kata sandi baru<input className={field} name="password" type="password" autoComplete="new-password" minLength={12} maxLength={128} required /></label>
          <button className={button} disabled={busy}>Atur kata sandi</button>
        </form>
      </section>}
      <section className={card} aria-label="Sesi aktif">
        <h2 className="text-xl font-bold">Sesi aktif</h2>
        <ul className="divide-y divide-rule">
          {profile?.sessions.map((session) => <li key={session.id} className="space-y-2 py-3">
            <p>{session.id === profile.currentSession ? "Sesi ini" : "Sesi lain"} · {dateLabel(session.createdAt)}</p>
            <p className="break-all text-sm text-muted">{session.userAgent || "Perangkat tidak diketahui"}</p>
            <button className={button} type="button" disabled={busy} onClick={() => void save({ action: "revoke-session", id: session.id })}>Akhiri sesi</button>
          </li>)}
        </ul>
      </section>
    </div>
  </>;
}
