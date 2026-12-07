import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { getSession, hasPermission, readSessionCookie, type Actor } from "@/server/auth/session";
import type { Permission } from "@/lib/permissions";
import { profileDetails } from "@/server/services/profile";
import { DashboardHeader } from "./header";
import { NotificationProvider } from "./notifications/state";

export async function adminToken() {
  return readSessionCookie(await headers());
}

export async function adminActor(permission?: Permission | "super") {
  const actor = await getSession(await adminToken());
  if (!actor) redirect("/admin/login");
  if (permission && !(permission === "super" ? actor.isSuperAdmin : hasPermission(actor, permission))) notFound();
  return actor;
}

export async function Workspace({ actor, title, actions, children }:
  { actor: Actor; title: string; actions?: React.ReactNode; children: React.ReactNode }) {
  const profile = await profileDetails(actor.id);
  if (!profile) notFound();
  const access = {
    manage: hasPermission(actor, "user:manage"),
    settings: hasPermission(actor, "settings:manage"),
    comments: hasPermission(actor, "comment:moderate"),
    audit: actor.isSuperAdmin,
    canImport: hasPermission(actor, "notion:import"),
  };
  return <NotificationProvider key={actor.id}>
    <DashboardHeader user={{ ...profile, name: actor.name, email: actor.email }}
      access={access} title={title} actions={actions}>{children}</DashboardHeader>
  </NotificationProvider>;
}
