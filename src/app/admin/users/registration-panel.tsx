"use client";

import { SingleSelect } from "@/components/ui/single-select";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/dialog";
import { approvalPresets, contribution, type AuthPolicy } from "@/lib/modern-auth";
import { permissionCatalog, type Permission } from "@/lib/permissions";
import { card, dateLabel, field, formText, request } from "../client";
import { StatusBadge } from "../status-badge";

export type RegistrationRow = {
  id: string; firstName: string; lastName: string; email: string; phone: string; reason: string;
  contribution: string; ipHash: string; deviceHash: string; validation: string;
  status: "pending" | "approved" | "rejected"; role: string | null; reviewReason: string | null; createdAt: string;
};

const statuses = { pending: "Menunggu", approved: "Disetujui", rejected: "Ditolak" };
const route = "/api/admin/users/registration";
const roles = Object.keys(approvalPresets) as (keyof typeof approvalPresets)[];

export function ApprovalPanel({ rows }: { rows: RegistrationRow[] }) {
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
    if (!review) return;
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
    <h2 className="font-display text-xl font-bold">Permintaan Pendaftaran</h2>
    {message && <p role="status">{message}</p>}
    {rows.length ? <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-rule text-muted"><tr>
          {["Pendaftar", "Kontribusi", "Info keamanan", "Tanggal daftar", "Status", "Tindakan"].map((name) =>
            <th key={name} scope="col" className="px-3 py-2">{name}</th>)}
        </tr></thead>
        <tbody className="divide-y divide-rule">
          {rows.map((row) => <tr id={"registration-" + row.id} className="scroll-mt-24 align-top target:bg-[var(--color-hover)]" key={row.id}>
            <td className="px-3 py-3"><strong>{row.firstName} {row.lastName}</strong><div>{row.email}</div><div>{row.phone}</div></td>
            <td className="min-w-44 px-3 py-3"><strong>{contribution[row.contribution as keyof typeof contribution] ?? row.contribution}</strong>
              <p className="whitespace-pre-wrap break-words text-muted">{row.reason}</p></td>
            <td className="min-w-40 px-3 py-3"><details><summary className="cursor-pointer">{row.validation}</summary>
              <dl className="space-y-1"><dt>Hash IP</dt><dd><code className="break-all">{row.ipHash}</code></dd>
                <dt>Hash perangkat</dt><dd><code className="break-all">{row.deviceHash}</code></dd></dl>
            </details></td>
            <td className="min-w-36 px-3 py-3">{dateLabel(row.createdAt)}</td>
            <td className="px-3 py-3"><StatusBadge tone={row.status === "approved" ? "green" : row.status === "pending" ? "amber" : "gray"}>
              {statuses[row.status]}</StatusBadge>{row.role && <p>{row.role}</p>}
              {row.reviewReason && <p className="min-w-32 whitespace-pre-wrap break-words text-muted">{row.reviewReason}</p>}</td>
            <td className="px-3 py-3">{row.status === "pending" && <div className="flex flex-wrap gap-2">
              <Button onClick={() => open(row, "approve")}>Setujui & atur izin</Button>
              <Button variant="outline" onClick={() => open(row, "reject")}>Tolak</Button>
            </div>}</td>
          </tr>)}
        </tbody>
      </table>
    </div> : <p className="text-muted">Belum ada permintaan pendaftaran.</p>}
    {review && <Modal open onOpenChange={(value) => { if (!value && !busy) setReview(undefined); }} dismissible={!busy}
      title={review.action === "approve" ? "Setujui & atur izin" : "Tolak pendaftaran"} description={review.row.email}>
      <form method="post" onSubmit={submit} className="space-y-4">
        {review.action === "approve" ? <>
          <label className="block">Preset peran<SingleSelect className="mt-1 block min-w-0" value={role} onValueChange={nextValue => {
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
        <Button type="submit" disabled={busy} variant={review.action === "reject" ? "destructive" : "default"}>
          {review.action === "approve" ? "Aktifkan akun" : "Tolak permintaan"}
        </Button>
      </form>
    </Modal>}
  </section>;
}

const switches = {
  open: "Buka pendaftaran publik", uniqueDeviceIp: "Batasi satu akun per perangkat atau IP",
  disposable: "Blokir email sementara dan domain terlarang", whitelist: "Gunakan whitelist email dan domain",
  captchaRequired: "Wajibkan CAPTCHA pada pendaftaran dan login", emailOtp: "OTP via email", phoneOtp: "OTP via HP / WhatsApp",
  authenticator: "Kode Authenticator sebagai metode masuk", password: "Kata sandi + verifikasi 2FA", privilegedTotp: "Wajibkan 2FA untuk Admin dan Editor",
} as const;
const toggle = (key: keyof typeof switches, policy: AuthPolicy) => <label key={key} className="flex items-center gap-3">
  <input type="checkbox" name={key} defaultChecked={policy[key]} />{switches[key]}
</label>;

export function SecurityPanel({ policy, secretConfigured }: { policy: AuthPolicy; secretConfigured: boolean }) {
  const router = useRouter();
  const [provider, setProvider] = useState(policy.provider);
  const [link, setLink] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>, invitation = false) {
    event.preventDefault();
    const element = event.currentTarget;
    const form = new FormData(element);
    const list = (name: string) => formText(form, name).split(/[\s,]+/).filter(Boolean);
    setBusy(true);
    setError("");
    setMessage("");
    try {
      if (invitation) {
        const result = await request<{ link: string }>(route, "POST", { action: "invite", email: formText(form, "email") });
        setLink(result.link);
      } else {
        await request(route, "POST", { action: "policy", policy: {
          ...Object.fromEntries(Object.keys(switches).map((key) => [key, form.has(key)])),
          blockedDomains: list("blockedDomains"), allowedDomains: list("allowedDomains"), allowedEmails: list("allowedEmails"),
          provider, siteKey: formText(form, "siteKey") || policy.siteKey, secretKey: formText(form, "secretKey"),
        } });
        const secret = element.elements.namedItem("secretKey");
        if (secret instanceof HTMLInputElement) secret.value = "";
        setMessage("Aturan disimpan.");
        router.refresh();
      }
    } catch (failure) { setError((failure as Error).message); }
    finally { setBusy(false); }
  }

  return <div className="space-y-4">
    {error && <p role="alert">{error}</p>}
    {message && <p role="status">{message}</p>}
    <form method="post" className={card} onSubmit={submit}>
      <fieldset className="space-y-3">
        <legend className="mb-2 font-display text-lg font-bold">Aturan pendaftaran</legend>
        {(["open", "uniqueDeviceIp", "disposable", "whitelist"] as const).map((key) => toggle(key, policy))}
        <div className="grid gap-3 lg:grid-cols-3">
          <label>Domain diblokir<textarea name="blockedDomains" className={field} rows={3} defaultValue={policy.blockedDomains.join("\n")} /></label>
          <label>Domain diizinkan<textarea name="allowedDomains" className={field} rows={3} defaultValue={policy.allowedDomains.join("\n")} /></label>
          <label>Email diizinkan<textarea name="allowedEmails" className={field} rows={3} defaultValue={policy.allowedEmails.join("\n")} /></label>
        </div>
      </fieldset>
      <fieldset className="space-y-3 border-t border-rule pt-3">
        <legend className="pr-2 font-display text-lg font-bold">CAPTCHA</legend>
        {toggle("captchaRequired", policy)}
        <label className="block">Penyedia<SingleSelect className="mt-1 block min-w-0" value={provider} onValueChange={nextValue => setProvider(nextValue as AuthPolicy["provider"])}>
          <option value="builtin">Kode gambar bawaan</option><option value="turnstile">Cloudflare Turnstile</option>
        </SingleSelect></label>
        {provider === "turnstile" && <div className="grid gap-3 sm:grid-cols-2">
          <label>Site key<input className={field} name="siteKey" defaultValue={policy.siteKey} /></label>
          <label>Secret key<input className={field} name="secretKey" type="password" autoComplete="new-password"
            placeholder={secretConfigured ? "Secret sudah tersimpan" : "Masukkan secret key"} /></label>
        </div>}
      </fieldset>
      <fieldset className="space-y-3 border-t border-rule pt-3">
        <legend className="pr-2 font-display text-lg font-bold">Login dan 2FA</legend>
        {(["emailOtp", "phoneOtp", "authenticator", "password", "privilegedTotp"] as const).map((key) => toggle(key, policy))}
        <p className="text-sm text-muted">Super Admin tetap memakai kata sandi dan 2FA agar akses pemilik terjaga.</p>
      </fieldset>
      <Button type="submit" disabled={busy}>Simpan aturan</Button>
    </form>
    <form method="post" onSubmit={(event) => void submit(event, true)} className={card}>
      <h2 className="font-display text-lg font-bold">Undangan privat</h2>
      <p className="text-sm text-muted">Tautan berlaku tujuh hari untuk alamat yang diundang. Pendaftaran tetap perlu disetujui.</p>
      <label className="block">Email undangan<input name="email" type="email" className={field} required /></label>
      <Button type="submit" disabled={busy}>Buat tautan</Button>
      {link && <label className="block">Tautan undangan<input readOnly onFocus={(event) => event.target.select()} value={link} className={field} /></label>}
    </form>
  </div>;
}
