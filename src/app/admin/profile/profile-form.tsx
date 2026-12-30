"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/dialog";
import { AtSign, Camera, Check, FileText, Globe, Link2, LogOut, Monitor, Pencil, RefreshCw, ShieldCheck, Smartphone, User as UserIcon, X } from "lucide-react";
import { Avatar } from "../avatar";
import { EditProfileModal, type EditableProfile } from "./edit-modal";
import { RecoveryCodes, TotpInstructions } from "../login/login-form";
import { useDashboardEnglish } from "../language";
import { SegmentedTabs, TabPanel } from "../ui/animated-tabs";
import { sessionDevice } from "./session-device";
import { card, dateLabel, field, formText, request } from "../client";

type User = EditableProfile & {
  email: string; hasPassword: boolean; isSuperAdmin: boolean; totpEnabled: boolean; createdAt: string; socialUrl: string | null;
};
type Session = { id: string; createdAt: string; expiresAt: string; ipHash: string | null; userAgent: string | null };
type Profile = Pick<User, "totpEnabled"> & { sessions: Session[]; currentSession: string };
type Setup = { challenge: string; secret: string; uri: string; qr: string };

const control = "h-10 rounded-lg text-sm";
const input = field + " h-10 py-0 text-sm";
const caption = "mb-1.5 block text-sm font-medium";
const badge = "inline-flex items-center gap-2 rounded-md border border-rule bg-paper px-2 py-1 text-xs font-semibold";

export function ProfileForm({ initial, role, tab, children }:
  { initial: User; role: string; tab: "profile" | "articles" | "security"; children: React.ReactNode }) {
  const english = useDashboardEnglish();
  const t = (id: string, en: string) => english ? en : id;
  const editButtonId = useId();
  const [editing, setEditing] = useState<HTMLButtonElement>();
  const [confirmation, setConfirmation] = useState<{ trigger: HTMLButtonElement; session?: string; device?: string }>();
  const sessionsHeadingId = useId();
  const [profile, setProfile] = useState<Profile>();
  const [setup, setSetup] = useState<Setup>();
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>();
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const user = { ...initial, totpEnabled: profile?.totpEnabled ?? initial.totpEnabled };
  const links = [
    ["LinkedIn", user.linkedin, Link2], ["Instagram", user.instagram, Camera], ["Twitter / X", user.twitter, AtSign],
    ["Website", user.website, Globe], [t("Media sosial", "Social media"), user.socialUrl, Link2],
  ] as const;
  const visibleLinks = links.filter(([, url]) => !!url);

  useEffect(() => {
    let live = true;
    request<Profile>("/api/auth/profile")
      .then((data) => { if (live) setProfile(data); })
      .catch((error) => { if (live) setError(error.message); });
    return () => { live = false; };
  }, []);

  function openEditor(trigger: HTMLButtonElement) {
    setError("");
    setMessage("");
    setEditing(trigger);
  }

  function closeEditor() {
    setEditing(undefined);
    setError("");
  }

  function closeConfirmation() {
    setConfirmation(undefined);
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
      setConfirmation(undefined);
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

  return <div className="min-w-0 space-y-6">
    <section className={card + " flex flex-col gap-4 !space-y-0 sm:flex-row sm:items-center sm:justify-between"}>
      <div className="flex min-w-0 items-center gap-4">
        <Avatar name={user.name} url={user.avatarUrl} className="size-16 text-xl sm:size-20" />
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <h2 className="min-w-0 font-display text-2xl font-bold [overflow-wrap:anywhere]">{user.name}</h2>
            <span className={badge + " text-accent"}>{role}</span>
          </div>
          <p className="text-sm text-muted">{t("Bergabung", "Joined")} {new Intl.DateTimeFormat(english ? "en-GB" : "id-ID", {
            dateStyle: "long", timeZone: "Asia/Jakarta",
          }).format(new Date(user.createdAt))}</p>
        </div>
      </div>
      <Button data-tour="profile-edit" id={editButtonId} variant="outline" className={control + " self-start sm:self-auto"}
        onClick={(event) => openEditor(event.currentTarget)}>
        <Pencil size={16} aria-hidden="true" />{t("Edit profil", "Edit profile")}
      </Button>
    </section>

    <div data-tour="profile-security" className="[&_[role=tab]]:!h-10 [&_[role=tab]]:!min-h-10 [&_[role=tab]]:!gap-2 [&_[role=tab]]:!rounded-lg">
      <SegmentedTabs group="profil" label={t("Bagian profil", "Profile sections")} value={tab} items={[
        { id: "profile", label: t("Profil", "Profile"), icon: UserIcon, href: "/admin/profile?tab=profile", testId: "profil-profil-tab" },
        { id: "articles", label: t("Artikel saya", "My articles"), icon: FileText, href: "/admin/profile?tab=articles", testId: "profil-artikel-tab" },
        { id: "security", label: t("Keamanan", "Security"), icon: ShieldCheck, href: "/admin/profile?tab=security", testId: "profil-keamanan-tab" },
      ]} />
    </div>
    {!editing && !confirmation && error && <p role="alert" className="text-sm text-[var(--color-danger)]">{error}</p>}
    {message && <p role="status" className="text-sm text-muted">{message}</p>}

    <TabPanel group="profil" value={tab}>
      {tab === "profile" && (user.bio?.trim() || visibleLinks.length || user.skills.length
        ? <div className="grid gap-6 xl:grid-cols-3">
          <section className={card + " min-w-0"}>
            <h3 className="font-display text-xl font-bold">{t("Tentang", "About")}</h3>
            <p className="whitespace-pre-wrap text-sm text-muted [overflow-wrap:anywhere]">{user.bio?.trim() ? user.bio : t("Belum ada bio.", "No bio yet.")}</p>
          </section>
          <section className={card + " min-w-0"}>
            <h3 className="font-display text-xl font-bold">{t("Tautan", "Links")}</h3>
            {visibleLinks.length ? <ul className="flex flex-wrap gap-x-4 gap-y-3">
              {visibleLinks.map(([label, url, Icon]) => <li key={label}>
                <a className="inline-flex items-center gap-2 rounded-md text-sm font-medium text-accent underline underline-offset-4 focus-visible:outline-focus"
                  href={url!} target="_blank" rel="noreferrer"><Icon size={16} aria-hidden="true" />{label}</a>
              </li>)}
            </ul> : <p className="text-sm text-muted">{t("Belum ada tautan.", "No links yet.")}</p>}
          </section>
          <section className={card + " min-w-0"}>
            <h3 className="font-display text-xl font-bold">{t("Keahlian", "Skills")}</h3>
            {user.skills.length ? <ul className="flex flex-wrap gap-2">
              {user.skills.map((skill) => <li key={skill} className="max-w-full rounded-md border border-rule bg-paper px-2.5 py-1 text-sm [overflow-wrap:anywhere]">{skill}</li>)}
            </ul> : <p className="text-sm text-muted">{t("Belum ada keahlian.", "No skills yet.")}</p>}
          </section>
        </div>
        : <section className={card}>
          <h3 className="font-display text-xl font-bold">{t("Profil belum lengkap", "Your profile is incomplete")}</h3>
          <p className="text-sm text-muted">{t("Tambahkan bio, tautan, atau keahlian.", "Add a bio, links, or skills.")}</p>
          <Button className={control} onClick={(event) => openEditor(event.currentTarget)}>
            <Pencil size={16} aria-hidden="true" />{t("Lengkapi profil", "Complete profile")}
          </Button>
        </section>)}
      {tab === "articles" && children}
      {tab === "security" && <div className="grid items-start gap-6 lg:grid-cols-2">
        <section className={card + " min-w-0"} aria-label="Autentikasi dua faktor">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-xl font-bold">{t("Autentikasi 2 faktor", "Two-factor authentication")}</h3>
            <span className={badge + (user.totpEnabled ? " text-accent" : " text-muted")}>
              {user.totpEnabled ? <ShieldCheck size={16} aria-hidden="true" /> : <X size={16} aria-hidden="true" />}
              {user.totpEnabled ? t("Aktif", "Enabled") : t("Nonaktif", "Disabled")}
            </span>
          </div>
          <p className="text-sm text-muted">{t("Wajib untuk Super Admin.", "Required for Super Admins.")}</p>
          {!user.isSuperAdmin && (setup ? <form method="post" className="space-y-4" onSubmit={submit("confirm-2fa", ["code"])}>
            <TotpInstructions {...setup} />
            <label className="block"><span className={caption}>Kode autentikator</span><input className={input} name="code" autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" required /></label>
            <Button type="submit" className={control} disabled={busy}><Check size={16} aria-hidden="true" />Aktifkan 2FA</Button>
          </form> : <form method="post" className="space-y-4" onSubmit={submit(user.totpEnabled ? "disable-2fa" : "start-2fa", user.totpEnabled ? ["currentPassword", "code"] : ["currentPassword"])}>
            {user.hasPassword ? <label className="block"><span className={caption}>Kata sandi saat ini</span><input className={input} type="password" name="currentPassword" autoComplete="current-password" required /></label> :
              <p className="text-sm text-muted">Masuk ulang dengan OTP sebelum mengubah 2FA.</p>}
            {user.totpEnabled && <label className="block"><span className={caption}>Kode autentikator</span><input className={input} name="code" autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" required /></label>}
            <Button type="submit" variant="outline" className={control} disabled={busy}>
              <ShieldCheck size={16} aria-hidden="true" />{user.totpEnabled ? "Nonaktifkan 2FA" : "Siapkan 2FA"}
            </Button>
          </form>)}
          {recoveryCodes && <RecoveryCodes codes={recoveryCodes} />}
          {user.totpEnabled && <Button type="button" variant="outline" className={control + " h-auto min-h-10 max-w-full text-left"}
            disabled={busy} onClick={(event) => { setError(""); setConfirmation({ trigger: event.currentTarget }); }}>
            <RefreshCw size={16} className="shrink-0" aria-hidden="true" />{t("Buat ulang kode pemulihan", "Regenerate recovery codes")}
          </Button>}
        </section>
        <section className={card + " min-w-0"} aria-labelledby={sessionsHeadingId}>
          <h3 id={sessionsHeadingId} tabIndex={-1} className="font-display text-xl font-bold">{t("Sesi aktif", "Active sessions")}</h3>
          {!profile ? <p className="text-sm text-muted">{error ? t("Sesi gagal dimuat.", "Sessions could not be loaded.") : t("Memuat sesi…", "Loading sessions…")}</p>
            : !profile.sessions.length ? <p className="text-sm text-muted">{t("Tidak ada sesi aktif.", "No active sessions.")}</p>
            : <ul className="divide-y divide-rule">
              {profile.sessions.map((session) => {
                const current = session.id === profile.currentSession;
                const device = sessionDevice(session.userAgent);
                const label = device.label || t("Perangkat tidak diketahui", "Unknown device");
                const DeviceIcon = device.mobile ? Smartphone : Monitor;
                return <li key={session.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="rounded-lg border border-rule bg-paper p-2 text-muted"><DeviceIcon size={16} aria-hidden="true" /></span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span title={session.userAgent ?? undefined} className="break-words text-sm font-semibold">{label}</span>
                        {current && <span className={badge + " text-accent"}>{t("Sesi ini", "This session")}</span>}
                      </div>
                      <p className="mt-1 text-sm text-muted">{t("Masuk", "Signed in")} · <time dateTime={session.createdAt}>{dateLabel(session.createdAt)}</time></p>
                    </div>
                  </div>
                  <Button variant={current ? "outline" : "destructive"} className={control} disabled={busy}
                    onClick={(event) => {
                      if (current) void save({ action: "revoke-session", id: session.id });
                      else { setError(""); setConfirmation({ trigger: event.currentTarget, session: session.id, device: label }); }
                    }}>
                    {current ? <LogOut size={16} aria-hidden="true" /> : <X size={16} aria-hidden="true" />}
                    {current ? t("Keluar", "Sign out") : t("Akhiri sesi", "End session")}
                  </Button>
                </li>;
              })}
            </ul>}
        </section>
        {!user.hasPassword && <section className={card}>
          <h3 className="font-display text-xl font-bold">Kata sandi</h3>
          <p className="text-sm text-muted">Atur kata sandi dalam 10 menit setelah masuk.</p>
          <form method="post" className="space-y-4" onSubmit={submit("password", ["password"])}>
            <label className="block"><span className={caption}>Kata sandi baru</span><input className={input} name="password" type="password" autoComplete="new-password" minLength={12} maxLength={128} required /></label>
            <Button type="submit" className={control} disabled={busy}><Check size={16} aria-hidden="true" />Atur kata sandi</Button>
          </form>
        </section>}
      </div>}
    </TabPanel>

    {editing && <EditProfileModal user={user} close={closeEditor}
      returnFocus={() => (editing.isConnected ? editing : document.getElementById(editButtonId))?.focus()}
      saved={() => setMessage("Perubahan disimpan.")} />}
    {confirmation && <Modal open compact dismissible={!busy}
      title={confirmation.session ? t("Akhiri sesi?", "End session?") : t("Buat ulang kode pemulihan?", "Regenerate recovery codes?")}
      description={confirmation.session
        ? t(`Sesi di ${confirmation.device} akan dikeluarkan.`, `The session on ${confirmation.device} will be signed out.`)
        : t("Kode pemulihan lama tidak berlaku lagi setelah kode baru dibuat.", "Old recovery codes will stop working once new codes are generated.")}
      testId="profil-keamanan-dialog"
      onOpenChange={(open) => { if (!open) closeConfirmation(); }}
      returnFocus={() => (confirmation.trigger.isConnected && !confirmation.trigger.disabled
        ? confirmation.trigger : document.getElementById(sessionsHeadingId))?.focus()}>
      <form method="post" className="space-y-4" aria-busy={busy}
        onSubmit={confirmation.session ? (event) => {
          event.preventDefault();
          void save({ action: "revoke-session", id: confirmation.session });
        } : submit("recovery-codes", ["code"])}>
        {error && <p role="alert" className="text-sm text-[var(--color-danger)]">{error}</p>}
        {!confirmation.session && <label className="block"><span className={caption}>{t("Kode autentikator", "Authenticator code")}</span>
          <input className={input} name="code" autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" required />
        </label>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" className={control} disabled={busy} onClick={closeConfirmation}>
            <X size={16} aria-hidden="true" />{t("Batal", "Cancel")}
          </Button>
          <Button type="submit" variant={confirmation.session ? "destructive" : "default"} className={control} disabled={busy}>
            {confirmation.session ? <X size={16} aria-hidden="true" /> : <RefreshCw size={16} aria-hidden="true" />}
            {confirmation.session ? t("Akhiri sesi", "End session") : t("Buat 8 kode baru", "Generate 8 new codes")}
          </Button>
        </div>
      </form>
    </Modal>}
  </div>;
}
