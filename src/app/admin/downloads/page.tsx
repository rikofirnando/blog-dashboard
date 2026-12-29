import { adminActor, Workspace } from "../workspace";
import { listResources } from "@/server/services/resources";
import { ResourcePanel } from "../resource-panel";

export default async function Page() {
  await adminActor("taxonomy:manage");
  return (
    <Workspace title="Unduhan">
      <ResourcePanel kind="downloads" initial={await listResources("downloads", false)} />
    </Workspace>
  );
}
