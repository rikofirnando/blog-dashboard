import { hasPermission } from "@/server/auth/session";
import { adminActor, Workspace } from "../workspace";
import { Library } from "./library";

export default async function Page() {
  const actor = await adminActor();
  return <Workspace actor={actor} title="Pustaka media"><Library actorId={actor.id}
    upload={hasPermission(actor, "media:upload")} remove={hasPermission(actor, "media:delete")} superAdmin={actor.isSuperAdmin} /></Workspace>;
}
