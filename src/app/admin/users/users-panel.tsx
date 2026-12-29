"use client";

import { SingleSelect } from "@/components/ui/single-select";
import { LoadingRegion } from "../ui/loading-region";
import { FormModalSkeleton, StatCardsSkeleton } from "../ui/skeleton";
import { useEffect, useState, type FormEvent } from "react";
import { permissionCatalog, permissionGroups, rolePresets, type Permission } from "@/lib/permissions";
import { approvalPresets } from "@/lib/modern-auth";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/dialog";
import { Card } from "@/components/ui/surface";
import { StatusBadge } from "../status-badge";
import { useConfirmDelete } from "../confirm-delete";
import { button, card, dateLabel, field, formText, request } from "../client";

type Actor = { id: string; superAdmin: boolean; permissions: string[] };
type Account = {
  id: string; email: string; name: string; isSuperAdmin: boolean; isActive: boolean;
  verified: boolean; isDummy: boolean; requireTotp: boolean; sessionLimit: number | null; totpEnabled: boolean; lastLoginAt: string | null; phoneNumber: string | null; telegramChatId: string | null; phoneNumberVerified: boolean; registrationRole: string | null; permissions: Permission[]; canEdit: boolean;
};
type Login = { createdAt: string; ipHash: string | null; userAgent: string | null };
type Details = { sessions: (Login & { id: string; expiresAt: string })[]; log: Login[] };
type Result = { link?: string; delivery?: string; simulation?: Record<Permission, boolean>; active?: boolean; verified?: boolean };
type Role = keyof typeof rolePresets;
const descriptions = Object.fromEntries(permissionCatalog);
const accountStatuses = { active: "Aktif", suspended: "Suspended / Nonaktif", pending: "Menunggu Verifikasi" };
const accountStatus = (account: Account) => !account.isActive ? "suspended" : account.verified ? "active" : "pending";
function accountRole(account: Account): Role {
  if (account.isSuperAdmin) return "Super Admin";
  if (account.registrationRole === "Author" && account.permissions.length === approvalPresets.Author.length &&
      approvalPresets.Author.every((code) => account.permissions.includes(code))) return "Author";
  return (Object.keys(rolePresets) as Role[]).find((role) => role !== "Super Admin" && role !== "Custom Role"
    && rolePresets[role].length === account.permissions.length && rolePresets[role].every((code) => account.permissions.includes(code))) ?? "Custom Role";
}

function policy(form: FormData) {
  const limit = formText(form, "sessionLimit");
  return { requireTotp: form.has("requireTotp"), sessionLimit: limit ? Number(limit) : null };
}

function AccountPolicy({ account }: { account?: Account }) {
  return <div className="flex flex-wrap items-end gap-4 rounded-lg border border-rule bg-paper p-3 text-sm">
    <label className="flex items-center gap-2"><input type="checkbox" name="requireTotp" defaultChecked={account?.requireTotp} />Wajib 2FA</label>
    <label>Batas sesi login<input className={field} name="sessionLimit" type="number" min={1} max={50} placeholder="Tanpa batas" defaultValue={account?.sessionLimit ?? ""} /></label>
  </div>;
}

function Grants({ actor, initial, initialSuper = false, canSetSuper = false }: {
  actor: Actor; initial: Permission[]; initialSuper?: boolean; canSetSuper?: boolean;
}) {
  const [selected, setSelected] = useState(initial);
  const [superAdmin, setSuperAdmin] = useState(initialSuper);
  const [role, setRole] = useState<Role>(initialSuper ? "Super Admin" : "Custom Role");
  const allowed = (code: Permission) => actor.superAdmin || (code !== "user:manage" && actor.permissions.includes(code));
  return <fieldset className="space-y-3">
    <legend className="font-semibold">Izin akses</legend>
    <div className="flex flex-wrap items-end gap-2">
      <label>Preset peran<SingleSelect className="mt-1 block min-w-0" value={role} onValueChange={nextValue => {
        const role = nextValue as Role;
        setRole(role);
        if (role !== "Custom Role") setSelected(rolePresets[role].filter(allowed));
        if (canSetSuper) setSuperAdmin(role === "Super Admin");
      }}>
        {(Object.keys(rolePresets) as Role[]).filter((entry) => entry !== "Super Admin" || initialSuper || canSetSuper).map((entry) => <option key={entry}>{entry}</option>)}
      </SingleSelect></label>
      <Button variant="outline" onClick={() => { setSelected(permissionCatalog.map(([code]) => code).filter(allowed)); setRole("Custom Role"); }}>Pilih Semua</Button>
      <Button variant="outline" onClick={() => { setSelected(initial); setSuperAdmin(initialSuper); setRole(initialSuper ? "Super Admin" : "Custom Role"); }}>Reset</Button>
    </div>
    {canSetSuper && <label className="flex items-center gap-2"><input type="checkbox" name="superAdmin" checked={superAdmin}
      onChange={(event) => { setSuperAdmin(event.target.checked); setRole(event.target.checked ? "Super Admin" : "Custom Role"); }} />Super Admin</label>}
    <div className="grid gap-2 lg:grid-cols-2">
      {Object.entries(permissionGroups).map(([group, codes]) => {
        const permissions = codes.filter(allowed);
        return permissions.length > 0 && <fieldset className="space-y-2 rounded-lg border border-rule p-3" key={group}>
          <legend className="px-1 text-sm font-semibold text-accent">{group}</legend>
          {permissions.map((code) => <label className="flex items-start gap-2" key={code}>
            <input className="mt-1" type="checkbox" name="permissions" value={code} checked={selected.includes(code)}
              onChange={(event) => { setSelected(event.target.checked ? [...selected, code] : selected.filter((value) => value !== code)); setRole("Custom Role"); }} />
            <span><code className="text-xs">{code}</code><span className="block text-sm text-muted">{descriptions[code]}</span></span>
          </label>)}
        </fieldset>;
      })}
    </div>
  </fieldset>;
}

export function UsersPanel({ actor, dummyEnabled }: { actor: Actor; dummyEnabled: boolean }) {
  const { confirmDelete, confirmation } = useConfirmDelete();
  const [tab, setTab] = useState<"accounts" | "dummy">("accounts");
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [simulation, setSimulation] = useState<{ account: Account; result: Result }>();
  const [accounts, setAccounts] = useState<Account[]>();
  const [selected, setSelected] = useState<string>();
  const [details, setDetails] = useState<Details>();
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const account = accounts?.find((user) => user.id === selected);

  useEffect(() => {
    const active = { value: true };
    request<Account[]>("/api/admin/users")
      .then((list) => { if (active.value) setAccounts(list); })
      .catch((error) => { if (active.value) { setAccounts([]); setError(error.message); } });
    return () => { active.value = false; };
  }, []);

  async function perform(work: () => Promise<void>) {
    setBusy(true);
    setError("");
    setMessage("");
    setLink("");
    try {
      await work();
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function mutate(path: string, method: string, data: unknown, deleting = false) {
    await perform(async () => {
      const result = await request<Result>(path, method, data);
      setLink(result.link ?? "");
      setMessage(result.delivery === "email" ? "Tautan dikirim melalui email." : "Perubahan disimpan.");
      setAccounts(await request<Account[]>("/api/admin/users"));
      if (deleting) { setSelected(undefined); setDetails(undefined); }
      else if (selected) setDetails(await request<Details>(`/api/admin/users/${selected}`));
      setRevision((value) => value + 1);
    });
  }

  function invite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void mutate("/api/admin/users", "POST", {
      name: formText(form, "name"), permissions: form.getAll("permissions"), ...policy(form),
      ...(tab === "dummy" ? { dummy: true } : { email: formText(form, "email"), ...(actor.superAdmin ? { superAdmin: form.has("superAdmin") } : {}) }),
    });
  }

  function update(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!account) return;
    const form = new FormData(event.currentTarget);
    void mutate(`/api/admin/users/${account.id}`, "PATCH", {
      action: "update", name: formText(form, "name"), permissions: form.getAll("permissions"), ...policy(form),
      ...(account.id === actor.id ? {} : { active: formText(form, "active") === "true" }),
      ...(actor.superAdmin && !account.isDummy ? { authPhone: formText(form, "authPhone") || null, ...(form.has("telegramChatId") ? { telegramChatId: formText(form, "telegramChatId") || null } : {}) } : {}),
      ...(actor.superAdmin && account.id !== actor.id && !account.isDummy ? { superAdmin: form.has("superAdmin") } : {}),
    });
  }

  function open(id: string) {
    void perform(async () => {
      setSelected(id);
      setDetails(undefined);
      setDetails(await request<Details>(`/api/admin/users/${id}`));
    });
  }

  const visible = (accounts ?? []).filter((user) => user.isDummy === (tab === "dummy") && (!roleFilter || accountRole(user) === roleFilter)
    && (!statusFilter || accountStatus(user) === statusFilter));
  const totals = (accounts ?? []).filter((user) => user.isDummy === (tab === "dummy"));
  function switchTab(next: typeof tab) {
    setTab(next);
    setSelected(undefined);
    setStatusFilter("");
    setRoleFilter("");
    setLink("");
  }

  if (!accounts) return <LoadingRegion testId="users-accounts-loading"><div className="space-y-4">
    <StatCardsSkeleton /><FormModalSkeleton /><FormModalSkeleton />
  </div></LoadingRegion>;
  return <div className="space-y-5">
    {confirmation}
    <div className="flex flex-wrap gap-2">
      <Button variant={tab === "accounts" ? "default" : "outline"} aria-pressed={tab === "accounts"} disabled={busy} onClick={() => switchTab("accounts")}>Pengguna</Button>
      {dummyEnabled && <Button variant={tab === "dummy" ? "default" : "outline"} aria-pressed={tab === "dummy"} disabled={busy} onClick={() => switchTab("dummy")}>User Dummy (Testing)</Button>}
    </div>
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {[["Total pengguna", totals.length], ...Object.entries(accountStatuses).map(([id, label]) => [label, totals.filter((user) => accountStatus(user) === id).length])]
        .map(([label, count]) => <Card key={label} className="border-t-2 border-t-accent"><p className="text-sm text-muted">{label}</p><p className="mt-1 text-2xl font-bold text-accent">{count}</p></Card>)}
    </div>
    {error && <p role="alert">{error}</p>}
    {message && <p role="status">{message}</p>}
    {link && <label className="block">Tautan sekali pakai<input className={field} value={link} readOnly onFocus={(event) => event.target.select()} /></label>}
    <details className={card} key={tab} open={tab === "dummy" ? undefined : true}>
      <summary className="cursor-pointer text-xl font-bold">{tab === "dummy" ? "Buat user dummy" : "Undang pengguna"}</summary>
      <form method="post" key={revision} className="space-y-4" onSubmit={invite}>
        <div className="grid gap-3 sm:grid-cols-2">
          <label>Nama<input className={field} name="name" maxLength={120} required /></label>
          {tab === "accounts" && <label>Email<input className={field} name="email" type="email" required /></label>}
        </div>
        <Grants actor={actor} initial={[]} canSetSuper={actor.superAdmin && tab === "accounts"} />
        <AccountPolicy />
        <Button type="submit" disabled={busy}>{tab === "dummy" ? "Buat user dummy" : "Buat undangan"}</Button>
      </form>
    </details>
    <section className={card} aria-label={tab === "dummy" ? "Daftar tester" : "Daftar pengguna"}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 className="font-display text-xl font-bold">{tab === "dummy" ? "Daftar tester" : "Daftar pengguna"}</h2>
        <div className="flex flex-wrap gap-2">
          <label className="text-sm">Peran<SingleSelect className="mt-1 block min-w-0" value={roleFilter} onValueChange={nextValue => setRoleFilter(nextValue)}>
            <option value="">Semua peran</option>{Object.keys(rolePresets).map((role) => <option key={role}>{role}</option>)}
          </SingleSelect></label>
          <label className="text-sm">Status<SingleSelect className="mt-1 block min-w-0" value={statusFilter} onValueChange={nextValue => setStatusFilter(nextValue)}>
            <option value="">Semua status</option>{Object.entries(accountStatuses).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </SingleSelect></label>
        </div>
      </div>
      <ul className="grid gap-3 xl:grid-cols-2">
        {visible.map((user) => <li key={user.id} className="space-y-3 rounded-lg border border-rule p-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div><p className="font-semibold">{user.name}</p><p className="break-all text-sm text-muted">{user.email}</p></div>
            <StatusBadge tone={accountStatus(user) === "active" ? "green" : accountStatus(user) === "pending" ? "amber" : "gray"}>{accountStatuses[accountStatus(user)]}</StatusBadge>
          </div>
          <p className="text-sm text-muted">{accountRole(user)} · Terakhir masuk {dateLabel(user.lastLoginAt)}</p>
          <p className="text-sm">Authenticator <StatusBadge tone={user.totpEnabled ? "green" : "gray"}>{user.totpEnabled ? "Aktif" : "Belum Aktif"}</StatusBadge></p>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" disabled={busy} onClick={() => open(user.id)}>Detail {user.name}</Button>
            {user.isDummy && user.canEdit && user.id !== actor.id && <>
              <Button variant="outline" role="switch" aria-checked={user.isActive} aria-label={`Status aktif ${user.name}`} disabled={busy}
                onClick={() => void mutate(`/api/admin/users/${user.id}`, "PATCH", { action: "update", active: !user.isActive })}>{user.isActive ? "Aktif" : "Nonaktif"}</Button>
              <Button variant="outline" disabled={busy} onClick={() => void perform(async () => {
                const result = await request<Result>(`/api/admin/users/${user.id}`, "PATCH", { action: "simulate-dummy" });
                setSimulation({ account: user, result });
              })}>Simulasikan Role / Uji Akses</Button>
              <Button variant="destructive" disabled={busy} onClick={() => confirmDelete({
                description: `Hapus user dummy “${user.name}”?`,
                onConfirm: () => void mutate(`/api/admin/users/${user.id}`, "PATCH", { action: "delete-dummy" }, true),
              })}>Hapus</Button>
            </>}
          </div>
        </li>)}
      </ul>
      {!visible.length && <p className="text-sm text-muted">Tidak ada pengguna untuk filter ini.</p>}
    </section>
    {simulation && <Modal title="Simulasikan Role / Uji Akses" description={simulation.account.email} open onOpenChange={(open) => { if (!open) setSimulation(undefined); }}>
      <p className="mb-3 text-sm">{!simulation.result.active ? "Tester nonaktif." : !simulation.result.verified ? "Tester menunggu verifikasi." : "Tester dapat masuk."}</p>
      <dl className="grid gap-2 sm:grid-cols-2">{Object.entries(simulation.result.simulation ?? {}).map(([code, allowed]) => <div key={code} className="rounded border border-rule p-2">
        <dt className="text-sm">{descriptions[code]}</dt><dd className="text-xs text-muted">{allowed ? "Diizinkan oleh peran" : "Ditolak oleh peran"}</dd>
      </div>)}</dl>
    </Modal>}
    {account && <section className={card} aria-label={`Detail ${account.name}`}>
      <h2 className="text-xl font-bold">{account.name}</h2>
      <p>Login terakhir · {dateLabel(account.lastLoginAt)} · 2FA {account.totpEnabled ? "aktif" : "nonaktif"}</p>
      {account.canEdit && <>
        <form method="post" key={`${account.id}-${revision}`} className="space-y-4" onSubmit={update}>
          <label className="block">Nama<input className={field} name="name" defaultValue={account.name} maxLength={120} required /></label>
          {account.id !== actor.id && <label className="block">Status akun<SingleSelect className="mt-1 block min-w-0" name="active" defaultValue={String(account.isActive)}>
            <option value="true">{account.verified ? "Aktif" : "Menunggu Verifikasi"}</option><option value="false">Suspended / Nonaktif</option>
          </SingleSelect></label>}
          {actor.superAdmin && !account.isDummy && <label className="block">Nomor login HP / WhatsApp
            <input className={field} type="tel" name="authPhone" defaultValue={account.phoneNumber ?? ""} />
            <span className="text-sm text-muted">{account.phoneNumberVerified ? "Nomor terverifikasi" : "Nomor belum terverifikasi"}</span>
          </label>}
          {actor.superAdmin && !account.isDummy && (!account.isSuperAdmin || account.id === actor.id) && <label className="block">Chat ID Telegram
            <input className={field} name="telegramChatId" inputMode="numeric" pattern="[1-9][0-9]{0,19}" defaultValue={account.telegramChatId ?? ""} />
          </label>}
          <AccountPolicy account={account} />
          <Grants actor={actor} initial={account.permissions} initialSuper={account.isSuperAdmin} canSetSuper={actor.superAdmin && account.id !== actor.id && !account.isDummy} />
          <button className={button} disabled={busy}>Simpan perubahan</button>
        </form>
        {account.id !== actor.id && <div className="flex flex-wrap gap-2">
          <button type="button" className={button} disabled={busy || !account.isActive}
            onClick={() => void mutate(`/api/admin/users/${account.id}`, "PATCH", { action: "reset-password" })}>{account.verified ? "Reset kata sandi" : "Kirim ulang undangan"}</button>
          <button type="button" className={button} disabled={busy || !account.totpEnabled}
            onClick={() => void mutate(`/api/admin/users/${account.id}`, "PATCH", { action: "reset-2fa" })}>Reset 2FA</button>
          {actor.superAdmin && !account.isSuperAdmin && <>
            <Button variant="outline" disabled={busy} onClick={() => void mutate(`/api/admin/users/${account.id}`, "PATCH", { action: "reset-sessions" })}>Reset sesi</Button>
            {!account.isDummy && <Button variant="destructive" disabled={busy} onClick={() => confirmDelete({
              description: `Hapus akun “${account.name}”? Artikel yang sudah ada tetap tersimpan.`,
              onConfirm: () => void mutate(`/api/admin/users/${account.id}`, "PATCH", { action: "delete-account" }, true),
            })}>Hapus akun</Button>}
          </>}
        </div>}
      </>}
      <LoginList heading="Sesi aktif" items={details?.sessions ?? []} />
      <LoginList heading="Riwayat login" items={details?.log ?? []} />
    </section>}
  </div>;
}

function LoginList({ heading, items }: { heading: string; items: Login[] }) {
  return <section className="space-y-2">
    <h3 className="font-semibold">{heading}</h3>
    {items.length === 0 ? <p className="text-sm text-muted">Belum ada data.</p> : <ul className="divide-y divide-rule">
      {items.map((item, index) => <li key={index} className="break-all py-2 text-sm">
        {dateLabel(item.createdAt)} · {item.userAgent || "Perangkat tidak diketahui"} · Hash IP {item.ipHash ?? "-"}
      </li>)}
    </ul>}
  </section>;
}
