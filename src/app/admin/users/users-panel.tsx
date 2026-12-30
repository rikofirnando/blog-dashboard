"use client";

import { SingleSelect } from "@/components/ui/single-select";
import { LoadingRegion } from "../ui/loading-region";
import { TableSkeleton } from "../ui/skeleton";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { permissionCatalog, permissionGroups, rolePresets, type Permission } from "@/lib/permissions";
import { approvalPresets } from "@/lib/modern-auth";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/dialog";
import * as Dialog from "@radix-ui/react-dialog";
import { Ban, CheckCheck, ChevronDown, Eye, FlaskConical, KeyRound, LoaderCircle, LogOut, MoreHorizontal, RefreshCw, RotateCcw, Save, Send, ShieldCheck, ShieldOff, Trash2, TriangleAlert, UserCheck, UserCog, UserPlus, Users, UserX, X } from "lucide-react";
import Link from "next/link";
import { SegmentedTabs, TabPanel } from "../ui/animated-tabs";
import { DashboardPageHeading } from "../header";
import { StatusBadge } from "../status-badge";
import { FreshLink, RegistrationInvitation } from "./registration-panel";
import { useDashboardEnglish } from "../language";
import { useConfirm } from "../ui/confirm-dialog";
import { useConfirmDelete } from "../confirm-delete";
import { card, dateLabel, field, formText, request } from "../client";

type Actor = { id: string; superAdmin: boolean; permissions: string[] };
type Account = {
  inviteExpiresAt: string | null;
  id: string; email: string; name: string; isSuperAdmin: boolean; isActive: boolean;
  verified: boolean; isDummy: boolean; requireTotp: boolean; sessionLimit: number | null; totpEnabled: boolean; lastLoginAt: string | null; phoneNumber: string | null; telegramChatId: string | null; phoneNumberVerified: boolean; registrationRole: string | null; permissions: Permission[]; canEdit: boolean;
};
type Login = { createdAt: string; ipHash: string | null; userAgent: string | null };
type Details = {
  sessions: (Login & { id: string; expiresAt: string })[];
  log: Login[];
  activity: { id: string; action: string; actor: string | null; createdAt: string }[];
};
type Result = { link?: string; delivery?: string; simulation?: Record<Permission, boolean>; active?: boolean; verified?: boolean };
type Tab = "accounts" | "approval" | "dummy" | "security";
type Stats = { active: number; pending: number; totp: number; suspended: number; total: number };
const control = "box-border h-10 rounded-lg text-sm";
const input = field + " " + control;
const select = { variant: "surface", className: "block min-w-0", triggerClassName: control + " w-full" } as const;
type Role = keyof typeof rolePresets;
const descriptions = Object.fromEntries(permissionCatalog);
const accountStatuses = { active: "Aktif", suspended: "Ditangguhkan", pending: "Menunggu Verifikasi" };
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
  const hintId = account ? "users-edit-session-hint" : "users-session-hint";
  return <fieldset className="grid items-end gap-x-4 gap-y-4 rounded-xl border border-rule p-5 sm:grid-cols-2">
    <legend className="px-2 font-semibold">Keamanan sesi</legend>
    <label className="flex h-10 items-center gap-2.5 text-sm"><input type="checkbox" role="switch" name="requireTotp" defaultChecked={account?.requireTotp}
      className="relative h-5 w-9 shrink-0 appearance-none rounded-full border border-rule bg-paper after:absolute after:left-0.5 after:top-0.5 after:size-3.5 after:rounded-full after:bg-current checked:border-accent checked:bg-accent checked:text-[var(--color-on-accent)] checked:after:translate-x-4 focus-visible:outline-focus" />Wajib 2FA</label>
    <label className="text-sm"><span className="mb-1.5 block">Batas sesi login (sesi)</span>
      <input className={input} name="sessionLimit" type="number" min={1} max={50} aria-describedby={hintId} defaultValue={account?.sessionLimit ?? ""} />
    </label>
    <p id={hintId} className="text-xs text-muted sm:col-start-2">Kosong = tanpa batas</p>
  </fieldset>;
}

function Grants({ actor, initial, initialSuper = false, canSetSuper = false, showEffectiveSuper = false, onChange }: {
  actor: Actor; initial: Permission[]; initialSuper?: boolean; canSetSuper?: boolean; showEffectiveSuper?: boolean; onChange?: () => void;
}) {
  const [selected, setSelected] = useState(initial);
  const [superAdmin, setSuperAdmin] = useState(initialSuper);
  const locked = showEffectiveSuper && superAdmin;
  const [role, setRole] = useState<Role>(initialSuper ? "Super Admin" : "Custom Role");
  const allowed = (code: Permission) => actor.superAdmin || (code !== "user:manage" && actor.permissions.includes(code));
  function change(codes: Permission[], checked: boolean) {
    setSelected((current) => checked ? [...new Set([...current, ...codes])] : current.filter((code) => !codes.includes(code)));
    setRole("Custom Role");
    onChange?.();
  }
  return <fieldset className="min-w-0 space-y-4">
    <legend className="mb-2 font-semibold">Peran & izin</legend>
    <div className="flex flex-wrap items-end gap-2">
      <label className="min-w-40 flex-1 text-sm"><span className="mb-1.5 block">Preset peran</span>
        <SingleSelect {...select} value={role} onValueChange={nextValue => {
          const next = nextValue as Role;
          setRole(next);
          if (next !== "Custom Role") setSelected(rolePresets[next].filter(allowed));
          if (canSetSuper) setSuperAdmin(next === "Super Admin");
          onChange?.();
        }}>
          {(Object.keys(rolePresets) as Role[]).filter((entry) => entry !== "Super Admin" || initialSuper || canSetSuper).map((entry) => <option key={entry}>{entry}</option>)}
        </SingleSelect>
      </label>
      <Button className={control} variant="outline" disabled={locked} onClick={() => change(permissionCatalog.map(([code]) => code).filter(allowed), true)}><CheckCheck size={16} aria-hidden />Pilih semua</Button>
      <Button className={control} variant="outline" onClick={() => {
        setSelected(initial); setSuperAdmin(initialSuper); setRole(initialSuper ? "Super Admin" : "Custom Role"); onChange?.();
      }}><RotateCcw size={16} aria-hidden />Reset</Button>
    </div>
    <div className="divide-y divide-rule rounded-xl border border-rule px-4">
      {Object.entries(permissionGroups).map(([group, codes]) => {
        const permissions = codes.filter(allowed);
        if (!permissions.length) return null;
        const count = locked ? permissions.length : permissions.filter((code) => selected.includes(code)).length;
        return <details key={group} open={permissions.includes("post:read")} className="group">
          <summary className="flex min-h-10 cursor-pointer list-none items-center gap-2 text-sm font-semibold [&::-webkit-details-marker]:hidden">
            <ChevronDown size={16} aria-hidden className="-rotate-90 group-open:rotate-0" />
            <span className="flex-1">{group}</span><span className="text-xs tabular-nums text-muted">{count}/{permissions.length}</span>
          </summary>
          <div className="space-y-2 pb-3">
            <label className="flex items-center gap-2.5 text-sm font-semibold">
              <input type="checkbox" checked={count === permissions.length} disabled={locked}
                ref={(element) => { if (element) element.indeterminate = count > 0 && count < permissions.length; }}
                onChange={(event) => change(permissions, event.target.checked)} />Semua<span className="sr-only"> izin {group}</span>
            </label>
            {permissions.map((code) => <label className="flex items-start gap-2.5" key={code}>
              <input className="mt-1" type="checkbox" name="permissions" value={code}
                checked={locked || selected.includes(code)} disabled={locked}
                onChange={(event) => change([code], event.target.checked)} />
              {/* Keep the original grant payload when the visual checkboxes are disabled. */}
              {locked && selected.includes(code) && <input type="hidden" name="permissions" value={code} />}
              <span className="text-sm">{descriptions[code]}<code className="block text-xs text-muted">{code}</code></span>
            </label>)}
          </div>
        </details>;
      })}
    </div>
    {canSetSuper && <div className="rounded-xl border border-rule bg-paper p-5 text-sm">
      <label className="flex items-center gap-2.5 font-semibold"><input type="checkbox" name="superAdmin" checked={superAdmin}
        onChange={(event) => { setSuperAdmin(event.target.checked); setRole(event.target.checked ? "Super Admin" : "Custom Role"); onChange?.(); }} />Super Admin</label>
      <p className="mt-2 flex items-start gap-2 text-muted"><TriangleAlert size={16} aria-hidden className="shrink-0" />Memberikan akses penuh ke pengaturan, pengguna, dan konten.</p>
    </div>}
  </fieldset>;
}

export function UsersPanel({ actor, dummyEnabled, registrationEnabled, registrationInvitations, tab, initialFilter, stats, children }: {
  actor: Actor; dummyEnabled: boolean; registrationEnabled: boolean; registrationInvitations?: { email: string; expiresAt: string }[]; tab: Tab; initialFilter?: string; stats: Stats; children: ReactNode;
}) {
  const { confirmDelete, confirmation } = useConfirmDelete();
  const en = useDashboardEnglish();
  const [inviteMode, setInviteMode] = useState<"role" | "registration">("role");
  const [registrationBusy, setRegistrationBusy] = useState(false);
  const listing = tab === "accounts" || tab === "dummy";
  const [view, setView] = useState({ tab, initialFilter });
  const [query, setQuery] = useState("");
  const [totpOnly, setTotpOnly] = useState(initialFilter === "2fa");
  const [inviteOpen, setInviteOpen] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [registrationEmail, setRegistrationEmail] = useState("");
  const [roleFormVersion, setRoleFormVersion] = useState(0);
  const { ask: askDiscard, dialog: discardDialog } = useConfirm();
  const [loadError, setLoadError] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const inFlight = useRef(false);
  const detailTrigger = useRef<HTMLButtonElement>(null);
  const [roleFilter, setRoleFilter] = useState("");
  const initialStatus = initialFilter === "active" || initialFilter === "suspended" ? initialFilter : "";
  const [statusFilter, setStatusFilter] = useState(initialStatus);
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

  if (view.tab !== tab || view.initialFilter !== initialFilter) {
    setView({ tab, initialFilter });
    setQuery("");
    setRoleFilter("");
    setStatusFilter(initialStatus);
    setTotpOnly(initialFilter === "2fa");
    setSelected(undefined);
    setDetails(undefined);
    setLink("");
    setMessage("");
    setError("");
  }

  useEffect(() => {
    if (!listing) return;
    const active = { value: true };
    request<Account[]>("/api/admin/users")
      .then((list) => { if (active.value) { setAccounts(list); setLoadError(false); } })
      .catch(() => { if (active.value) setLoadError(true); });
    return () => { active.value = false; };
  }, [listing, loadAttempt]);

  async function perform(work: () => Promise<void>) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    setMessage("");
    setLink("");
    try {
      await work();
    } catch (error) {
      setError((error as Error).message);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  async function mutate(path: string, method: string, data: unknown, deleting = false, afterSave?: () => void) {
    await perform(async () => {
      const result = await request<Result>(path, method, data);
      setLink(result.link ?? "");
      setMessage(result.delivery === "email" ? "Tautan dikirim melalui email." : "Perubahan disimpan.");
      afterSave?.();
      setAccounts(await request<Account[]>("/api/admin/users"));
      setLoadError(false);
      if (deleting) { setSelected(undefined); setDetails(undefined); }
      else if (selected) setDetails(await request<Details>(`/api/admin/users/${selected}`));
      setRevision((value) => value + 1);
    });
  }

  function invite(event: FormEvent<HTMLFormElement>, dummy = false) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void mutate("/api/admin/users", "POST", {
      name: formText(form, "name"), permissions: form.getAll("permissions"), ...policy(form),
      ...(dummy ? { dummy: true } : { email: formText(form, "email"), ...(actor.superAdmin ? { superAdmin: form.has("superAdmin") } : {}) }),
    }, false, dummy ? undefined : () => { setDirty(false); setInviteOpen(false); });
  }

  function confirmAccountAction(user: Account, label: string, icon: ReactNode, onConfirm: () => void) {
    confirmDelete({
      title: label,
      label,
      description: `${label} untuk ${user.name} (${user.email})?`,
      icon,
      onConfirm,
    });
  }

  function update(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!account) return;
    const form = new FormData(event.currentTarget);
    const other = account.id !== actor.id;
    const permissions = form.getAll("permissions");
    const settings = policy(form);
    const body = {
      action: "update", name: formText(form, "name"), ...settings,
      ...(other ? { permissions } : {}),
      ...(actor.superAdmin && !account.isDummy ? { authPhone: formText(form, "authPhone") || null, ...(form.has("telegramChatId") ? { telegramChatId: formText(form, "telegramChatId") || null } : {}) } : {}),
      ...(actor.superAdmin && other && !account.isDummy ? { superAdmin: form.has("superAdmin") } : {}),
    };
    const save = () => void mutate(`/api/admin/users/${account.id}`, "PATCH", body);
    const changesAccess = (other && account.permissions.some((code) => !permissions.includes(code))) ||
      (account.isSuperAdmin && body.superAdmin === false) ||
      settings.requireTotp !== account.requireTotp || settings.sessionLimit !== account.sessionLimit ||
      ("authPhone" in body && body.authPhone !== account.phoneNumber) ||
      ("telegramChatId" in body && body.telegramChatId !== account.telegramChatId);
    if (changesAccess) confirmAccountAction(account, "Ubah peran & akses", <UserCog size={16} aria-hidden />, save);
    else save();
  }

  function changeAccount(user: Account, action: string, label: string, icon: ReactNode, active?: boolean) {
    const change = () => void mutate(`/api/admin/users/${user.id}`, "PATCH", { action, active });
    if (active === true) change();
    else confirmAccountAction(user, label, icon, change);
  }

  function open(id: string) {
    void perform(async () => {
      setSelected(id);
      setDetails(undefined);
      setDetails(await request<Details>(`/api/admin/users/${id}`));
    });
  }

  const search = query.trim().toLocaleLowerCase("id");
  const visible = (accounts ?? []).filter((user) => user.isDummy === (tab === "dummy") && (!roleFilter || accountRole(user) === roleFilter)
    && (!statusFilter || accountStatus(user) === statusFilter) && (!totpOnly || user.totpEnabled)
    && (!search || `${user.name} ${user.email}`.toLocaleLowerCase("id").includes(search)));
  const real = accounts?.filter((user) => !user.isDummy);
  const pendingInvitations = real?.filter((user) => user.inviteExpiresAt) ?? [];
  const tabs = [
    { id: "accounts", label: "Pengguna", icon: Users },
    ...(registrationEnabled ? [{ id: "approval", label: "Permintaan", icon: UserCheck, count: stats.pending }] : []),
    ...(dummyEnabled ? [{ id: "dummy", label: "Akun uji", icon: FlaskConical }] : []),
    ...(registrationEnabled ? [{ id: "security", label: "Keamanan & registrasi", icon: ShieldCheck }] : []),
  ].map((item) => ({ ...item, href: "/admin/users?tab=" + item.id }));

  function discardInvitation(switching: boolean, trigger?: HTMLElement | null) {
    return askDiscard({
      testId: "pengguna-buang-undangan-dialog",
      title: en ? "Discard invitation details?" : "Buang isian undangan?",
      description: en
        ? (switching ? "Switching tabs will discard the unsaved invitation details." : "Closing this panel will discard the unsaved invitation details.")
        : (switching ? "Isian undangan belum disimpan. Jika berpindah tab sekarang, isian tersebut akan hilang."
          : "Isian undangan belum disimpan. Jika panel ditutup sekarang, isian tersebut akan hilang."),
      variant: "warning",
      cancelLabel: en ? "Keep editing" : "Lanjut mengedit",
      confirmLabel: en ? "Discard details" : "Buang isian",
    }, trigger ?? undefined);
  }

  async function changeInviteOpen(open: boolean, trigger?: HTMLElement) {
    if (!open) {
      if (inFlight.current || registrationBusy) return;
      if ((dirty || registrationEmail) && !(await discardInvitation(false, trigger))) return;
    }
    setDirty(false);
    setRegistrationEmail("");
    setError("");
    setInviteMode("role");
    setInviteOpen(open);
  }

  async function changeInviteMode(mode: typeof inviteMode) {
    if (mode === inviteMode || inFlight.current || registrationBusy) return;
    const isDirty = inviteMode === "role" ? dirty : registrationEmail.length > 0;
    if (isDirty) {
      if (!(await discardInvitation(true, document.getElementById("users-invite-tab-" + mode)))) return;
      if (inviteMode === "role") {
        setRoleFormVersion(version => version + 1);
        setDirty(false);
        setError("");
      } else {
        setRegistrationEmail("");
      }
    }
    setInviteMode(mode);
  }

  function accountActions(user: Account) {
    if (!user.canEdit || user.id === actor.id) return null;
    const path = `/api/admin/users/${user.id}`;
    return <details className="relative" onBlur={(event) => {
      if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
    }} onKeyDown={(event) => {
      if (event.key !== "Escape" || !event.currentTarget.open) return;
      event.stopPropagation();
      event.currentTarget.open = false;
      event.currentTarget.querySelector("summary")?.focus();
    }}>
      <summary aria-label={`Aksi ${user.name}`} className="flex size-10 cursor-pointer list-none items-center justify-center rounded-lg hover:bg-paper focus-visible:outline-focus [&::-webkit-details-marker]:hidden">
        <MoreHorizontal size={16} aria-hidden />
      </summary>
      <div className="absolute right-0 top-full z-20 grid w-max max-w-64 gap-1 rounded-xl border border-rule bg-card p-2 shadow-lg">
        {user.isDummy && <>
          <Button className={control} variant="ghost" disabled={busy} onClick={() => changeAccount(
            user, "update", user.isActive ? "Tangguhkan akun" : "Aktifkan akun", <UserX size={16} aria-hidden />, !user.isActive,
          )}>{user.isActive ? <UserX size={16} aria-hidden /> : <UserCheck size={16} aria-hidden />}
            {user.isActive ? "Tangguhkan" : "Aktifkan"}
          </Button>
          <Button className={control} variant="ghost" disabled={busy} onClick={() => void perform(async () => {
            const result = await request<Result>(path, "PATCH", { action: "simulate-dummy" });
            setSimulation({ account: user, result });
          })}><FlaskConical size={16} aria-hidden />Simulasikan Role / Uji Akses</Button>
        </>}
        <Button className={control} variant="ghost" disabled={busy || !user.isActive}
          onClick={() => user.verified
            ? changeAccount(user, "reset-password", "Reset kata sandi", <KeyRound size={16} aria-hidden />)
            : void mutate(path, "PATCH", { action: "resend-invite" })}><KeyRound size={16} aria-hidden />{user.verified ? "Reset kata sandi" : "Kirim ulang undangan"}</Button>
        <Button className={control} variant="ghost" disabled={busy || !user.totpEnabled}
          onClick={() => changeAccount(user, "reset-2fa", "Reset 2FA", <ShieldOff size={16} aria-hidden />)}><ShieldOff size={16} aria-hidden />Reset 2FA</Button>
        {actor.superAdmin && !user.isSuperAdmin && <Button className={control} variant="ghost" disabled={busy}
          onClick={() => changeAccount(user, "reset-sessions", "Akhiri semua sesi", <LogOut size={16} aria-hidden />)}><LogOut size={16} aria-hidden />Akhiri semua sesi</Button>}
        {(user.isDummy || (actor.superAdmin && !user.isSuperAdmin)) && <Button className={control} variant="destructive" disabled={busy} onClick={(event) => {
          event.currentTarget.closest("details")?.querySelector("summary")?.focus();
          confirmDelete({
            description: user.isDummy ? `Hapus akun uji “${user.name}” (${user.email})?` : `Hapus akun “${user.name}” (${user.email})? Artikel yang sudah ada tetap tersimpan.`,
            onConfirm: () => void mutate(path, "PATCH", { action: user.isDummy ? "delete-dummy" : "delete-account" }, true),
          });
        }}><Trash2 size={16} aria-hidden />{user.isDummy ? "Hapus" : "Hapus akun"}</Button>}
      </div>
    </details>;
  }

  return <>
    {discardDialog}
    <Dialog.Root open={inviteOpen} onOpenChange={changeInviteOpen}>
      <DashboardPageHeading title="Pengguna" actions={<Dialog.Trigger asChild>
        <Button className={control}><UserPlus size={16} aria-hidden />Undang pengguna</Button>
      </Dialog.Trigger>} />
      <Dialog.Portal>
        <Dialog.Overlay className="dashboard-overlay" onClick={() => void changeInviteOpen(false)} />
        <Dialog.Content className="fixed inset-y-0 right-0 z-50 flex h-dvh w-full max-w-[640px] flex-col bg-card text-ink shadow-xl"
          onInteractOutside={event => event.preventDefault()}>
          <header className="shrink-0 border-b border-rule p-5">
            <Dialog.Title className="font-display text-xl font-bold">Undang pengguna</Dialog.Title>
            <Dialog.Description className="mt-1 text-sm text-muted">
              {inviteMode === "role"
                ? (en ? "Enter the new user’s details and set their access." : "Isi identitas dan atur akses akun baru.")
                : (en ? "Create a registration link for a specific email address." : "Buat tautan pendaftaran untuk alamat email tertentu.")}
            </Dialog.Description>
          </header>
          {registrationEnabled && <div className="shrink-0 px-5 pt-4">
            <SegmentedTabs group="users-invite" label={en ? "Invitation type" : "Jenis undangan"} value={inviteMode}
              disabled={busy || registrationBusy} items={[
                { id: "role", label: en ? "Invite with a role" : "Undang dengan peran", onSelect: () => void changeInviteMode("role") },
                { id: "registration", label: en ? "Registration link" : "Tautan pendaftaran", onSelect: () => void changeInviteMode("registration") },
              ]} />
          </div>}
          <div id={registrationEnabled ? "users-invite-panel" : undefined} role={registrationEnabled ? "tabpanel" : undefined}
            aria-labelledby={registrationEnabled ? "users-invite-tab-" + inviteMode : undefined}
            className="flex min-h-0 flex-1 flex-col">
            <form key={roleFormVersion} method="post" className={inviteMode === "role" ? "flex min-h-0 flex-1 flex-col" : "hidden"} onSubmit={(event) => invite(event)} onChange={() => setDirty(true)}>
              <div className="min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain p-5">
                <fieldset className="grid items-end gap-x-4 gap-y-4 sm:grid-cols-2">
                  <legend className="mb-3 font-semibold">Identitas</legend>
                  <label className="text-sm"><span className="mb-1.5 block">Nama *</span><input className={input} name="name" maxLength={120} required /></label>
                  <label className="text-sm"><span className="mb-1.5 block">Email *</span><input className={input} name="email" type="email" required /></label>
                </fieldset>
                <Grants actor={actor} initial={[]} canSetSuper={actor.superAdmin} showEffectiveSuper onChange={() => setDirty(true)} />
                <AccountPolicy />
              </div>
              <footer className="shrink-0 space-y-3 border-t border-rule p-5">
                {error && <p role="alert">{error}</p>}
                <div className="flex flex-wrap justify-between gap-2">
                  <Button className={control} variant="outline" disabled={busy} onClick={event => void changeInviteOpen(false, event.currentTarget)}>
                    <X size={16} aria-hidden />{en ? "Cancel" : "Batal"}
                  </Button>
                  <Button type="submit" className={control} disabled={busy}>
                    {busy ? <LoaderCircle size={16} aria-hidden className="motion-safe:animate-spin" /> : <Send size={16} aria-hidden />}Buat undangan
                  </Button>
                </div>
              </footer>
            </form>
            {registrationEnabled && <div className={inviteMode === "registration" ? "flex min-h-0 flex-1 flex-col" : "hidden"}>
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-5">
                <RegistrationInvitation invitations={registrationInvitations ?? []}
                  onBusyChange={setRegistrationBusy} emailDraft={registrationEmail} onEmailChange={setRegistrationEmail} />
              </div>
              <footer className="shrink-0 border-t border-rule p-5">
                <Button className={control} variant="outline" disabled={registrationBusy}
                  onClick={event => void changeInviteOpen(false, event.currentTarget)}>
                  <X size={16} aria-hidden />{en ? "Close" : "Tutup"}
                </Button>
              </footer>
            </div>}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
    <div className="min-w-0 space-y-4">
    {confirmation}
    {tab !== "security" && <div data-tour="users-kpi" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {[
        { label: "Pengguna aktif", count: real?.filter((user) => accountStatus(user) === "active").length ?? stats.active, href: "?tab=accounts&filter=active" },
        { label: "Menunggu persetujuan", count: registrationEnabled ? stats.pending : "—", href: registrationEnabled ? "?tab=approval&filter=pending" : undefined },
        { label: "2FA aktif", count: real?.filter((user) => user.totpEnabled).length ?? stats.totp, total: real?.length ?? stats.total, href: "?tab=accounts&filter=2fa" },
        { label: "Ditangguhkan", count: real?.filter((user) => !user.isActive).length ?? stats.suspended, href: "?tab=accounts&filter=suspended" },
      ].map(({ label, count, total, href }) => {
        const style = "block min-w-0 rounded-xl border border-rule bg-card px-5 py-3";
        const content = <><p className="text-sm text-muted">{label}</p><p className="text-2xl font-bold tabular-nums">
          {count}{total != null && <span className="text-sm font-normal text-muted"> dari {total}</span>}</p></>;
        return href ? <Link key={label} href={href} scroll={false} onClick={(event) => {
          if (tab !== "accounts" || !href.endsWith("&filter=" + initialFilter) ||
            event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
          setQuery(""); setRoleFilter("");
          setStatusFilter(initialStatus);
          setTotpOnly(initialFilter === "2fa");
        }} className={style + " hover:border-accent focus-visible:outline-focus"}>{content}</Link>
          : <div key={label} className={style}>{content}</div>;
      })}
    </div>}
    <SegmentedTabs group="users" data-tour="users-tabs" label="Pengaturan pengguna" items={tabs} value={tab} />
    {!inviteOpen && !account && error && <p role="alert">{error}</p>}
    {message && <p role="status">{message}</p>}
    {link && !account && <FreshLink key={link} link={link} label="Tautan sekali pakai" />}
    <div data-tour="users-list">
      <TabPanel group="users" value={tab}>
        {children}
        {tab === "dummy" && <details className={card}>
          <summary className="cursor-pointer font-semibold">Buat akun uji</summary>
          <form method="post" key={revision} className="space-y-6" onSubmit={(event) => invite(event, true)}>
            <label className="block text-sm"><span className="mb-1.5 block">Nama</span><input className={input} name="name" maxLength={120} required /></label>
            <Grants actor={actor} initial={[]} />
            <AccountPolicy />
            <Button type="submit" className={control} disabled={busy}><FlaskConical size={16} aria-hidden />Buat akun uji</Button>
          </form>
        </details>}
        {tab === "accounts" && pendingInvitations.length > 0 && <section className={card}
          aria-labelledby="account-invitations-heading" data-testid="pengguna-undangan-aktivasi">
          <h2 id="account-invitations-heading" className="font-semibold">Undangan aktivasi tertunda</h2>
          <ul className="divide-y divide-rule">
            {pendingInvitations.map((user) => <li key={user.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0 break-words"><strong>{user.name}</strong> · {user.email}
                <p className="text-sm text-muted">Berlaku hingga {dateLabel(user.inviteExpiresAt)} WIB</p>
              </div>
              {user.canEdit && <div className="flex flex-wrap gap-2">
                <Button className={control} variant="outline" disabled={busy}
                  onClick={() => void mutate(`/api/admin/users/${user.id}`, "PATCH", { action: "resend-invite" })}>
                  <RefreshCw size={16} aria-hidden />Kirim ulang
                </Button>
                <Button className={control} variant="outline" disabled={busy}
                  onClick={() => changeAccount(user, "cancel-invite", "Batalkan undangan", <Ban size={16} aria-hidden />)}>
                  <Ban size={16} aria-hidden />Batalkan
                </Button>
              </div>}
            </li>)}
          </ul>
        </section>}
        {listing && <section className="space-y-4" aria-label={tab === "dummy" ? "Daftar akun uji" : "Daftar pengguna"}>
          <div className="grid grid-cols-2 items-end gap-x-4 gap-y-4 rounded-xl border border-rule bg-card p-3 md:grid-cols-[minmax(0,1fr)_minmax(0,11rem)_minmax(0,11rem)_auto]">
            <input className={input + " col-span-2 md:col-span-1"} type="search" value={query} onChange={(event) => setQuery(event.target.value)} aria-label="Cari nama atau email" placeholder="Cari nama atau email" />
            <SingleSelect {...select} aria-label="Peran" value={roleFilter} onValueChange={setRoleFilter}>
              <option value="">Semua peran</option>{Object.keys(rolePresets).map((role) => <option key={role}>{role}</option>)}
            </SingleSelect>
            <SingleSelect {...select} aria-label="Status" value={statusFilter} onValueChange={setStatusFilter}>
              <option value="">Semua status</option>{Object.entries(accountStatuses).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </SingleSelect>
            <Button className={control + " justify-self-start"} variant="outline" onClick={() => {
              setQuery(""); setRoleFilter(""); setStatusFilter(""); setTotpOnly(false);
            }}><RotateCcw size={16} aria-hidden />Reset</Button>
          </div>
          {totpOnly && <p className="text-sm text-muted" role="status">Filter: 2FA aktif</p>}
          {loadError ? <div role="alert" className={card}>
            <p>Daftar pengguna gagal dimuat.</p>
            <Button className={control} variant="outline" onClick={() => {
              setLoadError(false); setLoadAttempt((attempt) => attempt + 1);
            }}><RefreshCw size={16} aria-hidden />Coba lagi</Button>
          </div> : !accounts ? <LoadingRegion testId="users-accounts-loading"><TableSkeleton cols={6} /></LoadingRegion>
          : visible.length ? <table role="table" className="block w-full text-left text-sm md:table md:table-fixed md:rounded-xl md:border md:border-rule md:bg-card">
            <thead role="rowgroup" className="sr-only text-muted md:not-sr-only md:table-header-group"><tr role="row" className="border-b border-rule">
              {["Pengguna", "Peran", "2FA", "Status", "Terakhir masuk", "Aksi"].map((label, index) =>
                <th role="columnheader" scope="col" key={label} className={["w-[25%]", "w-[14%]", "w-[12%]", "w-[17%]", "w-[17%]", "w-[15%]"][index] + " px-3 py-2 font-semibold"}>{label}</th>)}
            </tr></thead>
            <tbody role="rowgroup" className="grid gap-3 md:table-row-group md:divide-y md:divide-rule">
              {visible.map((user) => {
                const status = accountStatus(user);
                const initials = user.name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("");
                return <tr role="row" key={user.id} className="grid min-w-0 grid-cols-1 gap-3 rounded-xl border border-rule bg-card p-5 md:table-row md:border-0">
                  <td role="cell" className="min-w-0 md:p-3"><div className="flex min-w-0 items-center gap-2.5">
                    <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-paper text-xs font-bold">{initials}</span>
                    <div className="min-w-0 [overflow-wrap:anywhere]"><p className="font-semibold">{user.name}</p><p className="text-xs text-muted">{user.email}</p></div>
                  </div></td>
                  <td role="cell" className="md:p-3"><span className="mr-2 text-muted md:hidden">Peran</span><span className="inline-block rounded-full bg-paper px-2 py-1 text-xs font-semibold">{accountRole(user)}</span></td>
                  <td role="cell" className="md:p-3"><span className="mr-2 text-muted md:hidden">2FA</span><StatusBadge tone={user.totpEnabled ? "green" : "gray"}><span className="whitespace-normal">{user.totpEnabled ? "Aktif" : "Belum aktif"}</span></StatusBadge></td>
                  <td role="cell" className="md:p-3"><span className="mr-2 text-muted md:hidden">Status</span><StatusBadge tone={status === "active" ? "green" : status === "pending" ? "amber" : "gray"}><span className="whitespace-normal">{accountStatuses[status]}</span></StatusBadge></td>
                  <td role="cell" className="text-muted md:p-3"><span className="mr-2 md:hidden">Terakhir masuk</span>{dateLabel(user.lastLoginAt)}</td>
                  <td role="cell" className="md:p-2"><div className="flex flex-wrap items-center justify-end">
                    <Button className={control + " px-2"} variant="ghost" aria-label={`Detail ${user.name}`} disabled={busy} onClick={(event) => { detailTrigger.current = event.currentTarget; open(user.id); }}><Eye size={16} aria-hidden />Detail</Button>
                    {accountActions(user)}
                  </div></td>
                </tr>;
              })}
            </tbody>
          </table> : <p className={card + " text-sm text-muted"}>Tidak ada pengguna untuk filter ini.</p>}
        </section>}
      </TabPanel>
    </div>
    {simulation && <Modal title="Simulasikan Role / Uji Akses" description={simulation.account.email} open onOpenChange={(open) => { if (!open) setSimulation(undefined); }}>
      <p className="mb-3 text-sm">{!simulation.result.active ? "Akun uji ditangguhkan." : !simulation.result.verified ? "Akun uji menunggu verifikasi." : "Akun uji dapat masuk."}</p>
      <dl className="grid gap-2 sm:grid-cols-2">{Object.entries(simulation.result.simulation ?? {}).map(([code, allowed]) => <div key={code} className="rounded border border-rule p-2">
        <dt className="text-sm">{descriptions[code]}</dt><dd className="text-xs text-muted">{allowed ? "Diizinkan oleh peran" : "Ditolak oleh peran"}</dd>
      </div>)}</dl>
    </Modal>}
    {account && <Modal open framed title={account.name} description={account.email}
      onOpenChange={(open) => { if (!open && !inFlight.current) { setSelected(undefined); setDetails(undefined); setLink(""); } }}
      dismissible={!busy} returnFocus={() => detailTrigger.current?.focus()}>
      <div className="min-h-0 space-y-6 overflow-y-auto p-5 [overflow-wrap:anywhere]">
        {error && <p role="alert">{error}</p>}
        {message && <p role="status">{message}</p>}
        {link && <FreshLink key={link} link={link} label="Tautan sekali pakai" />}
        <p>Login terakhir · {dateLabel(account.lastLoginAt)} · 2FA {account.totpEnabled ? "aktif" : "nonaktif"}</p>
        {account.canEdit && account.id !== actor.id && <div className="flex flex-wrap gap-2" data-testid="pengguna-detail-aksi">
          <Button className={control} variant="outline" disabled={busy} onClick={() => changeAccount(
            account, "update", account.isActive ? "Tangguhkan akun" : "Aktifkan akun",
            <UserX size={16} aria-hidden />, !account.isActive,
          )}>{account.isActive ? <UserX size={16} aria-hidden /> : <UserCheck size={16} aria-hidden />}
            {account.isActive ? "Tangguhkan" : "Aktifkan"}
          </Button>
          <Button className={control} variant="outline" disabled={busy || !account.totpEnabled}
            onClick={() => changeAccount(account, "reset-2fa", "Reset 2FA", <ShieldOff size={16} aria-hidden />)}>
            <ShieldOff size={16} aria-hidden />Reset 2FA
          </Button>
          {actor.superAdmin && !account.isSuperAdmin && <Button className={control} variant="outline" disabled={busy}
            onClick={() => changeAccount(account, "reset-sessions", "Akhiri semua sesi", <LogOut size={16} aria-hidden />)}>
            <LogOut size={16} aria-hidden />Akhiri semua sesi
          </Button>}
        </div>}
        {account.canEdit && <>
          <form method="post" key={`${account.id}-${revision}`} className="space-y-4" onSubmit={update}>
            <label className="block text-sm"><span className="mb-1.5 block">Nama</span><input className={input} name="name" defaultValue={account.name} maxLength={120} required /></label>
            {actor.superAdmin && !account.isDummy && <label className="block text-sm"><span className="mb-1.5 block">Nomor login HP / WhatsApp</span>
              <input className={input} type="tel" name="authPhone" defaultValue={account.phoneNumber ?? ""} />
              <span className="text-sm text-muted">{account.phoneNumberVerified ? "Nomor terverifikasi" : "Nomor belum terverifikasi"}</span>
            </label>}
            {actor.superAdmin && !account.isDummy && (!account.isSuperAdmin || account.id === actor.id) && <label className="block text-sm"><span className="mb-1.5 block">Chat ID Telegram</span>
              <input className={input} name="telegramChatId" inputMode="numeric" pattern="[1-9][0-9]{0,19}" defaultValue={account.telegramChatId ?? ""} />
            </label>}
            <AccountPolicy account={account} />
            {account.id !== actor.id && <Grants actor={actor} initial={account.permissions}
              initialSuper={account.isSuperAdmin} canSetSuper={actor.superAdmin && !account.isDummy} />}
            <Button type="submit" className={control} disabled={busy}><Save size={16} aria-hidden />Simpan perubahan</Button>
          </form>
        </>}
        <LoginList heading="Sesi aktif" items={details?.sessions ?? []} />
        <LoginList heading="Riwayat login" items={details?.log ?? []} />
        <section className="space-y-2" data-testid="pengguna-riwayat-aktivitas">
          <h3 className="font-semibold">Riwayat aktivitas</h3>
          {!details?.activity.length ? <p className="text-sm text-muted">Belum ada data.</p> :
            <ul className="divide-y divide-rule">
              {details.activity.map((event) => <li key={event.id} className="py-2 text-sm">
                <strong>{activityLabels[event.action] ?? event.action}</strong> · {dateLabel(event.createdAt)} · {event.actor ?? "Sistem"}
              </li>)}
            </ul>}
        </section>
      </div>
    </Modal>}
    </div>
  </>;
}

const activityLabels: Record<string, string> = {
  "auth.login": "Login", "auth.logout": "Logout", "auth.totp_enabled": "2FA diaktifkan",
  "auth.invite_accepted": "Undangan diterima", "auth.password_reset": "Kata sandi diatur ulang",
  "auth.sessions_replaced": "Sesi lama ditutup", "profile.revoke-session": "Sesi diakhiri",
  "profile.disable-2fa": "2FA dinonaktifkan", "profile.password": "Kata sandi diubah",
  "user.invited": "Undangan dibuat", "user.invite_resent": "Undangan diterbitkan ulang",
  "user.invite_cancelled": "Undangan dibatalkan", "user.role_changed": "Status Super Admin diubah",
  "user.permissions_changed": "Izin diubah", "user.suspended": "Akun ditangguhkan", "user.activated": "Akun diaktifkan",
  "user.totp_reset": "2FA diatur ulang", "user.reset-sessions": "Semua sesi diakhiri",
  "user.password_reset_requested": "Reset kata sandi diminta", "user.bootstrap_invited": "Undangan akun awal dibuat",
};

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
