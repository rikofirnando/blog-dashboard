import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { dummyAccountsEnabled, getSession, hasPermission, readSessionCookie } from "@/server/auth/session";
import { registrationAdminData } from "@/server/services/registration";
import { listUsers } from "@/server/services/user-admin";
import { ApprovalPanel, SecurityPanel } from "./registration-panel";
import { UsersPanel } from "./users-panel";

export default async function UsersPage({ searchParams }: { searchParams: Promise<{ tab?: string; filter?: string }> }) {
  const token = readSessionCookie(await headers());
  const actor = await getSession(token);
  if (!actor) redirect("/admin/login");
  if (!hasPermission(actor, "user:manage")) redirect("/admin/profile");
  const [{ tab, filter }, list, admin] = await Promise.all([
    searchParams, listUsers(actor), actor.isSuperAdmin ? registrationAdminData(token) : undefined,
  ]);
  const activeTab = admin && tab === "security" ? "security" :
    admin && tab === "approval" ? "approval" :
    dummyAccountsEnabled && tab === "dummy" ? "dummy" : "accounts";
  const real = list.filter((user) => !user.isDummy);
  return <UsersPanel tab={activeTab} initialFilter={filter}
    dummyEnabled={dummyAccountsEnabled} registrationEnabled={Boolean(admin)}
    registrationInvitations={admin?.invitations.flatMap(({ email, expiresAt }) => expiresAt ? [{ email, expiresAt: expiresAt.toISOString() }] : [])}
    actor={{ id: actor.id, superAdmin: actor.isSuperAdmin, permissions: actor.permissions }}
    stats={{
      active: real.filter((user) => user.isActive && user.verified).length,
      pending: admin?.requests.filter((row) => row.status === "pending").length ?? 0,
      totp: real.filter((user) => user.totpEnabled).length,
      suspended: real.filter((user) => !user.isActive).length,
      total: real.length,
    }}>
    {admin && activeTab === "approval" && <ApprovalPanel pendingOnly={filter === "pending"}
      rows={admin.requests.filter((row) => filter !== "pending" || row.status === "pending")
        .map((row) => ({ ...row, createdAt: row.createdAt.toISOString() }))} />}
    {admin && activeTab === "security" && <SecurityPanel policy={admin.policy} secretConfigured={admin.secretConfigured} />}
  </UsersPanel>;
}
