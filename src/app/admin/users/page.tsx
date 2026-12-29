import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { dummyAccountsEnabled, getSession, hasPermission, readSessionCookie } from "@/server/auth/session";
import { registrationAdminData } from "@/server/services/registration";
import { listUsers } from "@/server/services/user-admin";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/surface";
import { Workspace } from "../workspace";
import { ApprovalPanel, SecurityPanel } from "./registration-panel";
import { UsersPanel } from "./users-panel";

export default async function UsersPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const token = readSessionCookie(await headers());
  const actor = await getSession(token);
  if (!actor) redirect("/admin/login");
  if (!hasPermission(actor, "user:manage")) redirect("/admin/profile");
  const [{ tab }, list, admin] = await Promise.all([
    searchParams, listUsers(actor), actor.isSuperAdmin ? registrationAdminData(token) : undefined,
  ]);
  const activeTab = admin && tab === "security" ? "security" :
    admin && (tab === "approval" || !tab) ? "approval" : "accounts";
  const pending = admin?.requests.filter((row) => row.status === "pending").length ?? 0;
  const active = list.filter((entry) => entry.isActive && !entry.isDummy);
  const tabs = [
    ...(admin ? [{ id: "approval", label: "Permintaan Pendaftaran" }] : []),
    { id: "accounts", label: "Daftar Pengguna Aktif" },
    ...(admin ? [{ id: "security", label: "Aturan Registrasi & Keamanan" }] : []),
  ];
  return <Workspace title="Pengguna">
    <div className="space-y-5">
      <div data-tour="users-kpi" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {(admin ? [["Menunggu persetujuan", pending]] : []).concat([
          ["Pengguna aktif", active.length], ["2FA aktif", active.filter((user) => user.totpEnabled).length],
          ["Suspended", list.filter((entry) => !entry.isActive && !entry.isDummy).length],
        ]).map(([label, value]) => <Card key={label}>
          <p className="text-sm text-muted">{label}</p><p className="text-2xl font-bold tabular-nums text-accent">{value}</p>
        </Card>)}
      </div>
      <nav data-tour="users-tabs" aria-label="Pengaturan Pengguna" className="flex flex-wrap gap-2">
        {tabs.map(({ id, label }) => <Button key={id} asChild variant={activeTab === id ? "default" : "outline"}>
          <Link href={`/admin/users?tab=${id}`} scroll={false} aria-current={activeTab === id ? "page" : undefined}>
            {label}{id === "approval" && <span className="rounded-full border border-current px-2 text-xs">{pending}</span>}
          </Link>
        </Button>)}
      </nav>
      <div data-tour="users-list">
        {admin && activeTab === "approval" && <ApprovalPanel rows={admin.requests.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() }))} />}
        {admin && activeTab === "security" && <SecurityPanel policy={admin.policy} secretConfigured={admin.secretConfigured} />}
        {activeTab === "accounts" && <UsersPanel dummyEnabled={dummyAccountsEnabled} actor={{ id: actor.id, superAdmin: actor.isSuperAdmin, permissions: actor.permissions }} />}
      </div>
    </div>
  </Workspace>;
}
