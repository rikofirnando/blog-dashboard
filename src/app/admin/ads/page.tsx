import { adsWorkspace } from "@/server/services/ads";
import { hasPermission } from "@/server/auth/session";
import { adminActor, Workspace } from "../workspace";
import { AdsPanel } from "./panel";

export default async function Page() {
  const actor = await adminActor("settings:manage");
  return <Workspace actor={actor} title="Iklan">
    <AdsPanel {...await adsWorkspace()} canUpload={hasPermission(actor, "media:upload")} />
  </Workspace>;
}
