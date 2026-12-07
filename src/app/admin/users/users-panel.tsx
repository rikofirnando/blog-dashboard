"use client";

import { useEffect, useState, type FormEvent } from "react";
import { permissionCatalog, rolePresets, type Permission } from "@/lib/permissions";
import { button, card, dateLabel, field, formText, request } from "../client";

type Actor = { id: string; superAdmin: boolean; permissions: string[] };
type Account = {
  id: string; email: string; name: string; isSuperAdmin: boolean; isActive: boolean;
  totpEnabled: boolean; lastLoginAt: string | null; permissions: Permission[]; canEdit: boolean;
};
type Login = { createdAt: string; ipHash: string | null; userAgent: string | null };
type Details = { sessions: (Login & { id: string; expiresAt: string })[]; log: Login[] };
type Result = { link?: string; delivery?: string };

function Grants({ actor, initial }: { actor: Actor; initial: Permission[] }) {
  const [selected, setSelected] = useState(initial);
  const allowed = (code: Permission) => actor.superAdmin || (code !== "user:manage" && actor.permissions.includes(code));
  return <fieldset className="space-y-3">
    <legend className="font-semibold">Permission</legend>
    <div className="flex flex-wrap gap-2">
      {Object.entries(rolePresets).map(([role, codes]) =>
        <button className={button} type="button" key={role} onClick={() => setSelected(codes.filter(allowed))}>{role}</button>,
      )}
    </div>
    <div className="grid gap-2 sm:grid-cols-2">
      {permissionCatalog.filter(([code]) => allowed(code)).map(([code, description]) =>
        <label className="flex items-start gap-2" key={code}>
          <input className="mt-1" type="checkbox" name="permissions" value={code} checked={selected.includes(code)}
            onChange={(event) => setSelected(event.target.checked ? [...selected, code] : selected.filter((value) => value !== code))} />
          <span><code>{code}</code><span className="block text-sm text-muted">{description}</span></span>
        </label>,
      )}
    </div>
  </fieldset>;
}

export function UsersPanel({ actor }: { actor: Actor }) {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [selected, setSelected] = useState<string>();
  const [details, setDetails] = useState<Details>();
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const account = accounts.find((user) => user.id === selected);

  useEffect(() => {
    const active = { value: true };
    request<Account[]>("/api/admin/users")
      .then((list) => { if (active.value) setAccounts(list); })
      .catch((error) => { if (active.value) setError(error.message); });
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

  async function mutate(path: string, method: string, data: unknown) {
    await perform(async () => {
      const result = await request<Result>(path, method, data);
      setLink(result.link ?? "");
      setMessage(result.delivery === "email" ? "Tautan dikirim melalui email." : "Perubahan disimpan.");
      setAccounts(await request<Account[]>("/api/admin/users"));
      if (selected) setDetails(await request<Details>(`/api/admin/users/${selected}`));
      setRevision((value) => value + 1);
    });
  }

  function invite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void mutate("/api/admin/users", "POST", {
      email: formText(form, "email"), name: formText(form, "name"), permissions: form.getAll("permissions"),
    });
  }

  function update(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!account) return;
    const form = new FormData(event.currentTarget);
    void mutate(`/api/admin/users/${account.id}`, "PATCH", {
      action: "update", name: formText(form, "name"), permissions: form.getAll("permissions"),
      ...(account.id === actor.id ? {} : { active: form.has("active") }),
      ...(actor.superAdmin && account.id !== actor.id ? { superAdmin: form.has("superAdmin") } : {}),
    });
  }

  function open(id: string) {
    void perform(async () => {
      setSelected(id);
      setDetails(undefined);
      setDetails(await request<Details>(`/api/admin/users/${id}`));
    });
  }

  return <div className="space-y-5">
    {error && <p role="alert">{error}</p>}
    {message && <p role="status">{message}</p>}
    {link && <label className="block">Tautan sekali pakai<input className={field} value={link} readOnly onFocus={(event) => event.target.select()} /></label>}
    <form method="post" key={`invite-${revision}`} className={card} onSubmit={invite}>
      <h2 className="text-xl font-bold">Undang pengguna</h2>
      <label className="block">Nama<input className={field} name="name" maxLength={120} required /></label>
      <label className="block">Email<input className={field} name="email" type="email" required /></label>
      <Grants actor={actor} initial={[]} />
      <button className={button} disabled={busy}>Buat undangan</button>
    </form>
    <section className={card} aria-label="Daftar pengguna">
      <h2 className="text-xl font-bold">Daftar pengguna</h2>
      <ul className="divide-y divide-rule">
        {accounts.map((user) => <li key={user.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
          <div><p className="font-semibold">{user.name}</p><p className="break-all text-sm text-muted">
            {user.email} · {user.isActive ? "Aktif" : "Nonaktif"}{user.isSuperAdmin && " · Super Admin"}
          </p></div>
          <button type="button" className={button} disabled={busy} onClick={() => open(user.id)}>Detail {user.name}</button>
        </li>)}
      </ul>
    </section>
    {account && <section className={card} aria-label={`Detail ${account.name}`}>
      <h2 className="text-xl font-bold">{account.name}</h2>
      <p>Login terakhir · {dateLabel(account.lastLoginAt)} · 2FA {account.totpEnabled ? "aktif" : "nonaktif"}</p>
      {account.canEdit && <>
        <form method="post" key={`${account.id}-${revision}`} className="space-y-4" onSubmit={update}>
          <label className="block">Nama<input className={field} name="name" defaultValue={account.name} maxLength={120} required /></label>
          {account.id !== actor.id && <label className="block"><input type="checkbox" name="active" defaultChecked={account.isActive} /> Akun aktif</label>}
          {actor.superAdmin && account.id !== actor.id && <label className="block"><input type="checkbox" name="superAdmin" defaultChecked={account.isSuperAdmin} /> Super Admin</label>}
          <Grants actor={actor} initial={account.permissions} />
          <button className={button} disabled={busy}>Simpan perubahan</button>
        </form>
        {account.id !== actor.id && <div className="flex flex-wrap gap-2">
          <button type="button" className={button} disabled={busy || !account.isActive}
            onClick={() => void mutate(`/api/admin/users/${account.id}`, "PATCH", { action: "reset-password" })}>Buat tautan reset kata sandi</button>
          <button type="button" className={button} disabled={busy || !account.totpEnabled}
            onClick={() => void mutate(`/api/admin/users/${account.id}`, "PATCH", { action: "reset-2fa" })}>Reset 2FA</button>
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
        {dateLabel(item.createdAt)} · {item.userAgent || "Perangkat tidak diketahui"} · Hash IP {item.ipHash ?? "—"}
      </li>)}
    </ul>}
  </section>;
}
