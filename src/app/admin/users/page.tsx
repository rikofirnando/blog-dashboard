import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getSession, hasPermission, readSessionCookie } from "@/server/auth/session";
import { Workspace } from "../workspace";
import { UsersPanel } from "./users-panel";

export default async function UsersPage() {
  const actor = await getSession(readSessionCookie(await headers()));
  if (!actor) redirect("/admin/login");
  if (!hasPermission(actor, "user:manage")) redirect("/admin/profile");
  return <Workspace actor={actor} title="Pengguna">
    <UsersPanel actor={{ id: actor.id, superAdmin: actor.isSuperAdmin, permissions: actor.permissions }} />
  </Workspace>;
}
