"use client";

import { SingleSelect } from "@/components/ui/single-select";
import { useRef, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Ban, Bot, Check, Copy, Info, KeyRound, LoaderCircle, RefreshCw, RotateCcw, Save, Send, TriangleAlert, UserPlus, X, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/dialog";
import { approvalPresets, contribution, type AuthPolicy } from "@/lib/modern-auth";
import { permissionCatalog, type Permission } from "@/lib/permissions";
import { card, dateLabel, field, formText, request } from "../client";
import { SaveBar } from "../ui/controls";
import { toast } from "../ui/feedback";
import { createSecurityDraft, securityPayload, splitPolicyList, type PolicyListKey, type SecurityDraft } from "./security-draft";
import { useConfirm } from "../ui/confirm-dialog";
import { useDashboardEnglish } from "../language";
import { StatusBadge } from "../status-badge";

export type RegistrationRow = {
  id: string; firstName: string; lastName: string; email: string; phone: string; reason: string;
  contribution: string; ipHash: string; deviceHash: string; validation: string;
  status: "pending" | "approved" | "rejected"; role: string | null; reviewReason: string | null; createdAt: string;
};

const control = "box-border h-10 rounded-lg text-sm";
const input = field + " " + control;
const select = { variant: "surface", className: "mt-1.5 block min-w-0", triggerClassName: control + " w-full" } as const;
const cellLabels = ["Pendaftar", "Kontribusi", "Info keamanan", "Tanggal daftar", "Status", "Aksi"];
const statuses = { pending: "Menunggu", approved: "Disetujui", rejected: "Ditolak" };
const route = "/api/admin/users/registration";
const roles = Object.keys(approvalPresets) as (keyof typeof approvalPresets)[];

export function ApprovalPanel({ rows, pendingOnly }: { rows: RegistrationRow[]; pendingOnly: boolean }) {
  const router = useRouter();
  const [review, setReview] = useState<{ row: RegistrationRow; action: "approve" | "reject" }>();
  const [role, setRole] = useState<keyof typeof approvalPresets>("Author");
  const [grants, setGrants] = useState<Permission[]>(approvalPresets.Author);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  function open(row: RegistrationRow, action: "approve" | "reject") {
    setError("");
    setMessage("");
    setRole("Author");
    setGrants(approvalPresets.Author);
    setReview({ row, action });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!review || busy) return;
    setBusy(true);
    setError("");
    try {
      await request(route, "POST", { id: review.row.id, action: review.action,
        ...(review.action === "approve" ? { role, permissions: grants } : { reason: formText(new FormData(event.currentTarget), "reason") }),
      });
      setMessage(review.action === "approve" ? "Pendaftaran disetujui." : "Pendaftaran ditolak.");
      setReview(undefined);
      router.refresh();
    } catch (failure) { setError((failure as Error).message); }
    finally { setBusy(false); }
  }

  return <section className={card}>
    <h2 className="font-display text-xl font-bold">Permintaan pendaftaran</h2>
    {pendingOnly && <div className="flex flex-wrap items-center gap-3">
      <p className="text-sm text-muted">Filter: menunggu persetujuan</p>
      <Button asChild className={control} variant="outline"><Link href="/admin/users?tab=approval" scroll={false}><RotateCcw size={16} aria-hidden />Reset</Link></Button>
    </div>}
    {message && <p role="status">{message}</p>}
    {rows.length ? <div className="min-w-0">
      <table role="table" className="block w-full text-left text-sm lg:table lg:table-fixed">
        <thead role="rowgroup" className="sr-only border-b border-rule text-muted lg:not-sr-only lg:table-header-group"><tr role="row">
          {cellLabels.map((name) =>
            <th role="columnheader" key={name} scope="col" className="px-3 py-2">{name}</th>)}
        </tr></thead>
        <tbody role="rowgroup" className="grid gap-4 lg:table-row-group lg:divide-y lg:divide-rule">
          {rows.map((row) => <tr role="row" id={"registration-" + row.id} className="grid min-w-0 gap-3 rounded-xl border border-rule p-4 align-top [overflow-wrap:anywhere] target:bg-[var(--color-hover)] lg:table-row lg:border-0" key={row.id}>
            <td role="cell" className="min-w-0 lg:px-3 lg:py-3"><strong>{row.firstName} {row.lastName}</strong><div>{row.email}</div><div>{row.phone}</div></td>
            <td role="cell" className="min-w-0 lg:px-3 lg:py-3"><strong>{contribution[row.contribution as keyof typeof contribution] ?? row.contribution}</strong>
              <p className="whitespace-pre-wrap break-words text-muted">{row.reason}</p></td>
            <td role="cell" className="min-w-0 lg:px-3 lg:py-3"><details><summary className="cursor-pointer">{row.validation}</summary>
              <dl className="space-y-1"><dt>Hash IP</dt><dd><code className="break-all">{row.ipHash}</code></dd>
                <dt>Hash perangkat</dt><dd><code className="break-all">{row.deviceHash}</code></dd></dl>
            </details></td>
            <td role="cell" className="min-w-0 lg:px-3 lg:py-3">{dateLabel(row.createdAt)}</td>
            <td role="cell" className="min-w-0 lg:px-3 lg:py-3"><StatusBadge tone={row.status === "approved" ? "green" : row.status === "pending" ? "amber" : "gray"}>
              {statuses[row.status]}</StatusBadge>{row.role && <p>{row.role}</p>}
              {row.reviewReason && <p className="whitespace-pre-wrap break-words text-muted">{row.reviewReason}</p>}</td>
            <td role="cell" className="min-w-0 lg:px-3 lg:py-3">{row.status === "pending" && <div className="flex flex-wrap gap-2">
              <Button className={control} onClick={() => open(row, "approve")}><Check size={16} aria-hidden />Setujui</Button>
              <Button className={control} variant="destructive" onClick={() => open(row, "reject")}><X size={16} aria-hidden />Tolak</Button>
            </div>}</td>
          </tr>)}
        </tbody>
      </table>
    </div> : <p className="text-muted">Belum ada permintaan pendaftaran.</p>}
    {review && <Modal open onOpenChange={(value) => { if (!value && !busy) setReview(undefined); }} dismissible={!busy}
      title={review.action === "approve" ? "Setujui & atur izin" : "Tolak pendaftaran"} description={review.row.email}>
      <form method="post" onSubmit={submit} className="space-y-4">
        {review.action === "approve" ? <>
          <label className="block">Preset peran<SingleSelect {...select} value={role} onValueChange={nextValue => {
            const value = nextValue as keyof typeof approvalPresets;
            setRole(value);
            setGrants(approvalPresets[value]);
          }}>{roles.map((value) => <option key={value}>{value}</option>)}</SingleSelect></label>
          <fieldset className="grid gap-2 sm:grid-cols-2">
            <legend className="mb-2 font-semibold">Izin akses</legend>
            {permissionCatalog.map(([code, label]) => <label key={code} className="flex gap-2 rounded border border-rule p-2 text-sm">
              <input type="checkbox" checked={grants.includes(code)} onChange={(event) => {
                setGrants(event.target.checked ? [...grants, code] : grants.filter((item) => item !== code));
                setRole("Custom");
              }} />{label}
            </label>)}
          </fieldset>
        </> : <label className="block">Alasan penolakan (opsional)<textarea name="reason" className={field} maxLength={500} rows={3} /></label>}
        {error && <p role="alert">{error}</p>}
        <Button type="submit" className={control} disabled={busy} variant={review.action === "reject" ? "destructive" : "default"}>
          {review.action === "approve" ? <><Check size={16} aria-hidden />Aktifkan akun</> : <><X size={16} aria-hidden />Tolak permintaan</>}
        </Button>
      </form>
    </Modal>}
  </section>;
}

export function FreshLink({ link, label }: { link: string; label: string }) {
  const en = useDashboardEnglish();
  const [notice, setNotice] = useState("");
  return <div className="space-y-2">
    <div className="flex flex-wrap items-end gap-2">
      <label className="min-w-0 flex-1 text-sm">{label}
        <input readOnly onFocus={(event) => event.target.select()} value={link} className={input} />
      </label>
      <Button type="button" className={control} variant="outline" onClick={async () => {
        try {
          await navigator.clipboard.writeText(link);
          setNotice(en ? "Link copied." : "Tautan disalin.");
        } catch {
          setNotice(en ? "Could not copy. Copy from the field instead." : "Tidak dapat menyalin otomatis. Salin dari kolom tautan.");
        }
      }}><Copy size={16} aria-hidden />{en ? "Copy link" : "Salin tautan"}</Button>
    </div>
    {notice && <p role="status" className="text-sm">{notice}</p>}
  </div>;
}

export function RegistrationInvitation({ invitations, onBusyChange, emailDraft, onEmailChange }: {
  invitations: { email: string; expiresAt: string }[];
  onBusyChange: (busy: boolean) => void;
  emailDraft: string;
  onEmailChange: (email: string) => void;
}) {
  const router = useRouter();
  const { ask, dialog } = useConfirm();
  const [link, setLink] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const en = useDashboardEnglish();
  const sending = useRef(false);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void changeInvitation("invite", formText(new FormData(event.currentTarget), "email"));
  }

  async function changeInvitation(action: "invite" | "resend-invite" | "cancel-invite", email: string) {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    onBusyChange(true);
    setError("");
    setMessage("");
    setLink("");
    try {
      const result = await request<{ link?: string }>(route, "POST", { action, email });
      if (action === "invite") onEmailChange("");
      setLink(result.link ?? "");
      setMessage(action === "cancel-invite" ? "Undangan dibatalkan." :
        result.link ? "Tautan baru siap disalin." : "Undangan dikirim melalui email.");
      router.refresh();
    } catch (failure) { setError((failure as Error).message); }
    finally { sending.current = false; setBusy(false); onBusyChange(false); }
  }

  return <div className="min-w-0 space-y-6">
    {dialog}
    <form method="post" onSubmit={submit} className={card}>
      <p className="text-sm text-muted">{en ? "The link is valid for 7 days for the invited email address. Registration still requires approval." : "Tautan berlaku 7 hari untuk alamat yang diundang. Pendaftaran tetap perlu disetujui."}</p>
      <label className="block text-sm"><span className="mb-1.5 block">{en ? "Invitation email" : "Email undangan"}</span>
        <input name="email" type="email" className={input} value={emailDraft} readOnly={busy} required
          onChange={event => onEmailChange(event.target.value)} />
      </label>
      <Button type="submit" className={control} disabled={busy}>
        {busy ? <LoaderCircle size={16} aria-hidden className="motion-safe:animate-spin" /> : <Send size={16} aria-hidden />}
        {en ? "Create link" : "Buat tautan"}
      </Button>
      {error && <p role="alert" className="break-words text-sm">{error}</p>}
      {message && <p role="status" className="text-sm">{message}</p>}
      {link && <FreshLink key={link} link={link} label={en ? "Invitation link" : "Tautan undangan"} />}
    </form>
    <section className={card} aria-labelledby="registration-invitations-heading" data-testid="pengguna-undangan-privat">
      <h3 id="registration-invitations-heading" className="font-semibold">Undangan pendaftaran tertunda</h3>
      {!invitations.length && <p className="text-sm text-muted">Tidak ada undangan tertunda.</p>}
      <ul className="divide-y divide-rule">
        {invitations.map(({ email, expiresAt }) => <li key={email} className="flex flex-wrap items-center justify-between gap-3 py-3">
          <div className="min-w-0 max-w-full [overflow-wrap:anywhere]"><strong>{email}</strong>
            <p className="text-sm text-muted">Berlaku hingga {dateLabel(expiresAt)} WIB</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button className={control} variant="outline" disabled={busy} onClick={() => void changeInvitation("resend-invite", email)}>
              <RefreshCw size={16} aria-hidden />Kirim ulang
            </Button>
            <Button className={control} variant="outline" disabled={busy} onClick={async event => {
              if (await ask({
                testId: "pengguna-batalkan-undangan-dialog",
                title: en ? "Cancel registration invitation?" : "Batalkan undangan pendaftaran?",
                description: en ? `The registration link for ${email} will be disabled and can no longer be used.`
                  : `Tautan pendaftaran untuk ${email} akan dinonaktifkan dan tidak dapat digunakan lagi.`,
                variant: "danger",
                cancelLabel: en ? "Go back" : "Kembali",
                confirmLabel: en ? "Yes, cancel" : "Ya, batalkan",
                icon: <Ban size={20} aria-hidden />,
                actionIcon: <Ban size={16} aria-hidden />,
              }, event.currentTarget)) void changeInvitation("cancel-invite", email);
            }}><Ban size={16} aria-hidden />Batalkan</Button>
          </div>
        </li>)}
      </ul>
    </section>
  </div>;
}

const switches = {
  open: ["Buka pendaftaran publik", "Siapa pun dapat mendaftar tanpa tautan undangan.", "Open public registration", "Anyone can register without an invitation."],
  uniqueDeviceIp: ["Batasi satu akun per perangkat atau IP", "Jaringan bersama (kampus, kantor, seluler) bisa ikut terblokir.", "Limit to one account per device or IP", "Shared networks (campus, office, mobile) may also be blocked."],
  disposable: ["Blokir email sementara dan domain terlarang", "Tolak alamat email sementara dan domain dalam daftar blokir.", "Block disposable email and banned domains", "Reject disposable addresses and domains on the blocklist."],
  whitelist: ["Gunakan whitelist email dan domain", "Batasi pendaftaran ke email atau domain yang diizinkan.", "Use an email and domain allowlist", "Limit registration to allowed addresses or domains."],
  captchaRequired: ["Wajibkan CAPTCHA pada pendaftaran dan login", "Minta verifikasi manusia pada kedua formulir.", "Require CAPTCHA for registration and sign-in", "Ask for human verification on both forms."],
  emailOtp: ["OTP via email", "Kirim kode sekali pakai ke email.", "Email OTP", "Send a one-time code by email."],
  phoneOtp: ["OTP via HP / WhatsApp", "Kirim kode sekali pakai ke nomor pengguna.", "Phone / WhatsApp OTP", "Send a one-time code to the user's phone."],
  authenticator: ["Authenticator", "Gunakan kode dari aplikasi Authenticator.", "Authenticator", "Use a code from an authenticator app."],
  password: ["Kata sandi + 2FA", "Gunakan kata sandi dan verifikasi dua faktor.", "Password + 2FA", "Use a password and two-factor verification."],
  privilegedTotp: ["Wajibkan 2FA untuk Admin dan Editor", "Admin dan Editor harus mengaktifkan 2FA.", "Require 2FA for Admins and Editors", "Admins and Editors must enable 2FA."],
} as const;

function PolicyCard({ icon: Icon, title, description, children }: {
  icon: LucideIcon; title: string; description: string; children: ReactNode;
}) {
  return <section className={card + " min-w-0"}>
    <header>
      <h2 className="flex items-center gap-2 font-display text-lg font-bold"><Icon size={18} aria-hidden />{title}</h2>
      <p className="mt-1 text-sm text-muted">{description}</p>
    </header>
    {children}
  </section>;
}

export function SecurityPanel({ policy, secretConfigured }: { policy: AuthPolicy; secretConfigured: boolean }) {
  const router = useRouter();
  const en = useDashboardEnglish();
  const [saved, setSaved] = useState(() => createSecurityDraft(policy));
  const [draft, setDraft] = useState(saved);
  const [hasSecret, setHasSecret] = useState(secretConfigured);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const saving = useRef(false);
  const saveButton = useRef<HTMLButtonElement>(null);
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  const wording = (id: string, english: string) => en ? english : id;
  const relaxed = [
    !saved.open && draft.open && wording("Membuka pendaftaran publik", "Open public registration"),
    saved.captchaRequired && !draft.captchaRequired && wording("Mematikan CAPTCHA", "Turn off CAPTCHA"),
    saved.privilegedTotp && !draft.privilegedTotp && wording("Mematikan kewajiban 2FA untuk Admin dan Editor", "Stop requiring 2FA for Admins and Editors"),
  ].filter(Boolean);

  function update<K extends keyof SecurityDraft>(key: K, value: SecurityDraft[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  function toggle(key: keyof typeof switches) {
    const [label, help, englishLabel, englishHelp] = switches[key];
    return <label key={key} className="flex min-h-10 cursor-pointer items-center justify-between gap-x-4 rounded-lg hover:bg-[var(--color-hover)]">
      <span className="min-w-0">
        <span id={key + "-label"} className="block text-sm font-medium">{wording(label, englishLabel)}</span>
        <span id={key + "-help"} className="block text-xs text-muted">{wording(help, englishHelp)}</span>
      </span>
      <input type="checkbox" role="switch" name={key} className="ui-switch shrink-0 focus-visible:outline-focus"
        aria-labelledby={key + "-label"} aria-describedby={key + "-help"}
        checked={draft[key]} onChange={(event) => update(key, event.target.checked)} />
    </label>;
  }

  function listField(key: PolicyListKey, label: string, example: string) {
    return <div className="min-w-0">
      <label htmlFor={key} className="mb-1.5 block text-sm font-medium">{label}</label>
      <textarea id={key} name={key} rows={3} value={draft[key]} onChange={(event) => update(key, event.target.value)}
        className={field + " block resize-y text-sm"} placeholder={example} aria-describedby={key + "-help"} />
      <p id={key + "-help"} className="mt-1.5 flex flex-wrap justify-between gap-1 text-xs text-muted">
        <span>{wording("Pisahkan dengan baris baru, koma, atau spasi.", "Separate entries with a newline, comma, or space.")}</span>
        <span>{splitPolicyList(draft[key]).length} {wording("entri", "entries")}</span>
      </p>
    </div>;
  }

  async function save() {
    if (saving.current || !dirty) return;
    saving.current = true;
    setBusy(true);
    setConfirming(false);
    const payload = securityPayload(draft, saved.siteKey);
    try {
      await request(route, "POST", payload);
      const next = createSecurityDraft({ ...payload.policy, siteKey: payload.policy.siteKey.trim() });
      if (payload.policy.secretKey.trim()) setHasSecret(true);
      setSaved(next);
      setDraft(next);
      toast({ message: wording("Aturan disimpan.", "Settings saved.") });
      router.refresh();
    } catch (failure) {
      toast({ message: wording("Gagal menyimpan aturan.", "Could not save settings.") + " " + (failure as Error).message, error: true });
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving.current || confirming || !dirty) return;
    if (relaxed.length) setConfirming(true);
    else void save();
  }

  return <form method="post" onSubmit={submit} className="min-w-0 space-y-6">
    <fieldset disabled={busy} className="grid min-w-0 items-start gap-6 min-[1280px]:grid-cols-2">
      <PolicyCard icon={UserPlus} title={wording("Pendaftaran", "Registration")}
        description={wording("Tentukan siapa yang boleh mengajukan pendaftaran.", "Choose who can submit a registration request.")}>
        <div className="space-y-4">
          {toggle("open")}
          {toggle("uniqueDeviceIp")}
          {toggle("disposable")}
          {draft.disposable && listField("blockedDomains", wording("Domain diblokir", "Blocked domains"), "contoh.com, contoh.net")}
          {toggle("whitelist")}
          {draft.whitelist && <div className="grid gap-x-4 gap-y-4 sm:grid-cols-2">
            {listField("allowedDomains", wording("Domain diizinkan", "Allowed domains"), "contoh.com")}
            {listField("allowedEmails", wording("Email diizinkan", "Allowed emails"), "nama@contoh.com")}
          </div>}
        </div>
      </PolicyCard>
      <div className="grid min-w-0 gap-6">
        <PolicyCard icon={Bot} title="CAPTCHA"
          description={wording("Atur perlindungan terhadap bot saat pendaftaran dan masuk.", "Set bot protection for registration and sign-in.")}>
          {toggle("captchaRequired")}
          <div className="w-full max-w-[360px]">
            <label htmlFor="registration-captcha-provider" className="mb-1.5 block text-sm font-medium">{wording("Penyedia", "Provider")}</label>
            <SingleSelect id="registration-captcha-provider" {...select} className="block min-w-0" value={draft.provider}
              disabled={!draft.captchaRequired || busy} onValueChange={(value) => update("provider", value as AuthPolicy["provider"])}>
              <option value="builtin">{wording("Kode gambar bawaan", "Built-in image code")}</option>
              <option value="turnstile">Cloudflare Turnstile</option>
            </SingleSelect>
          </div>
          {draft.provider === "turnstile" && <div className="grid gap-x-4 gap-y-4 sm:grid-cols-2">
            <label className="block min-w-0 text-sm"><span className="mb-1.5 block">Site key</span>
              <input className={input} name="siteKey" value={draft.siteKey} onChange={(event) => update("siteKey", event.target.value)} />
            </label>
            <label className="block min-w-0 text-sm"><span className="mb-1.5 block">Secret key</span>
              <input className={input} name="secretKey" type="password" autoComplete="new-password" value={draft.secretKey}
                onChange={(event) => update("secretKey", event.target.value)}
                placeholder={hasSecret ? wording("Secret sudah tersimpan", "Secret already saved") : wording("Masukkan secret key", "Enter the secret key")} />
            </label>
          </div>}
        </PolicyCard>
        <PolicyCard icon={KeyRound} title={wording("Masuk & 2FA", "Sign-in & 2FA")}
          description={wording("Pilih metode masuk dan atur kewajiban verifikasi dua faktor.", "Choose sign-in methods and two-factor verification requirements.")}>
          <fieldset className="min-w-0 space-y-4">
            <legend className="mb-1.5 text-sm font-semibold">{wording("Metode masuk", "Sign-in methods")}</legend>
            {(["emailOtp", "phoneOtp", "authenticator", "password"] as const).map(toggle)}
          </fieldset>
          <fieldset className="min-w-0">
            <legend className="mb-1.5 text-sm font-semibold">{wording("Kewajiban", "Requirements")}</legend>
            {toggle("privilegedTotp")}
          </fieldset>
          <div className="flex items-start gap-2 rounded-lg border border-rule bg-[var(--color-hover)] p-3 text-sm text-muted">
            <Info size={16} className="mt-0.5 shrink-0" aria-hidden />
            <p>{wording("Super Admin tetap memakai kata sandi dan 2FA agar akses pemilik terjaga.", "Super Admins still use a password and 2FA to protect owner access.")}</p>
          </div>
        </PolicyCard>
      </div>
    </fieldset>
    <SaveBar dirty={dirty} saving={busy} saveButtonRef={saveButton}
      saveContent={<><Save size={16} aria-hidden />{wording("Simpan", "Save")}</>}>
      <Button type="button" className={control} variant="outline" disabled={busy} onClick={() => setDraft(saved)}>
        <RotateCcw size={16} aria-hidden />{wording("Batalkan", "Discard")}
      </Button>
    </SaveBar>
    <Modal open={confirming} onOpenChange={setConfirming} returnFocus={() => saveButton.current?.focus()} compact
      title={wording("Konfirmasi perubahan keamanan", "Confirm security changes")}
      description={wording("Perubahan berikut akan melonggarkan keamanan.", "These changes will loosen security.")}>
      <ul className="list-disc space-y-1 pl-5 text-sm">{relaxed.map((label) => <li key={String(label)}>{label}</li>)}</ul>
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <Button type="button" className={control} variant="outline" onClick={() => setConfirming(false)}>
          <X size={16} aria-hidden />{wording("Kembali", "Go back")}
        </Button>
        <Button type="button" className={control} onClick={() => void save()}>
          <TriangleAlert size={16} aria-hidden />{wording("Tetap simpan", "Save anyway")}
        </Button>
      </div>
    </Modal>
  </form>;
}
