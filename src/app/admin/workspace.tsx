import { cache } from "react";
import { moderationTotals } from "@/server/services/comments";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { getSession, hasManagementPermission, hasPermission, readSessionCookie } from "@/server/auth/session";
import type { Permission } from "@/lib/permissions";
import { canManageFeedback, unreadSubmissions } from "@/server/services/public-submissions";
import { unreadNotifications } from "@/server/services/dashboard-notifications";
import { profileDetails } from "@/server/services/profile";
import { DashboardPageHeading, DashboardShell } from "./header";
import { NotificationProvider } from "./notifications/state";

export async function adminToken() {
  return readSessionCookie(await headers());
}

const currentActor = cache(async () => getSession(await adminToken()));

export async function adminActor(permission?: Permission | "super") {
  const actor = await currentActor();
  if (!actor) redirect("/admin/login");
  if (permission && !(permission === "super" ? actor.isSuperAdmin : hasPermission(actor, permission))) notFound();
  return actor;
}

export function Workspace({ title, actions, children }: {
  title: string; actions?: React.ReactNode; children: React.ReactNode;
}) {
  return <><DashboardPageHeading title={title} actions={actions} />{children}</>;
}

export async function AdminWorkspace({ children }: { children: React.ReactNode }) {
  const actor = await currentActor();
  if (!actor) return children;
  const feedback = canManageFeedback(actor);
  const comments = hasPermission(actor, "comment:moderate");
  const [profile, feedbackCount, notificationCount, totals] = await Promise.all([profileDetails(actor.id), feedback ? unreadSubmissions("feedback") : 0, unreadNotifications(actor), comments ? moderationTotals() : []]);
  if (!profile) return children;
  const access = {
    feedback, feedbackCount, notificationCount,
    createPost: hasPermission(actor, "post:create"),
    uploadMedia: hasPermission(actor, "media:upload"),
    resources: hasPermission(actor, "taxonomy:manage"),
    manage: hasPermission(actor, "user:manage"),
    scheduler: hasManagementPermission(actor, "scheduler:manage"),
    ads: hasManagementPermission(actor, "ads:manage"),
    settings: hasPermission(actor, "settings:manage"),
    comments, pending: totals.find(row => row.status === "pending")?.total ?? 0,
    audit: actor.isSuperAdmin,
    canImport: hasPermission(actor, "notion:import"),
  };
  return <NotificationProvider key={actor.id} initialUnread={notificationCount}>
    <DashboardShell user={{ ...profile, name: actor.name, email: actor.email }}
      access={access}>{children}</DashboardShell>
  </NotificationProvider>;
}
