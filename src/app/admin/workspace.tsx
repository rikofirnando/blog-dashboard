import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { getSession, hasManagementPermission, hasPermission, readSessionCookie, type Actor } from "@/server/auth/session";
import type { Permission } from "@/lib/permissions";
import { canManageFeedback, unreadSubmissions } from "@/server/services/public-submissions";
import { unreadNotifications } from "@/server/services/dashboard-notifications";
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
  const feedback = canManageFeedback(actor);
  const [profile, feedbackCount, notificationCount] = await Promise.all([profileDetails(actor.id), feedback ? unreadSubmissions("feedback") : 0, unreadNotifications(actor)]);
  if (!profile) notFound();
  const access = {
    feedback, feedbackCount, notificationCount,
    manage: hasPermission(actor, "user:manage"),
    scheduler: hasManagementPermission(actor, "scheduler:manage"),
    ads: hasManagementPermission(actor, "ads:manage"),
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
