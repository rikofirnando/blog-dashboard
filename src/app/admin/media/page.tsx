import { hasPermission } from "@/server/auth/session";
import { adminActor, Workspace } from "../workspace";
import { Library } from "./library";

export default async function Page({ searchParams }: { searchParams: Promise<{ upload?: string }> }) {
  const [actor, search] = await Promise.all([adminActor(), searchParams]);
  return <Workspace actor={actor} title="Pustaka media"><Library actorId={actor.id}
    initialUpload={search.upload === "true" && hasPermission(actor, "media:upload")} upload={hasPermission(actor, "media:upload")} remove={hasPermission(actor, "media:delete")} superAdmin={actor.isSuperAdmin} /></Workspace>;
}
