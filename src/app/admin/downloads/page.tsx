import { adminActor, Workspace } from "../workspace";
import { listResources } from "@/server/services/resources";
import { ResourcePanel } from "../resource-panel";

export default async function Page() {
  const actor = await adminActor("taxonomy:manage");
  return (
    <Workspace actor={actor} title="Unduh">
      <ResourcePanel kind="downloads" initial={await listResources("downloads", false)} />
    </Workspace>
  );
}
