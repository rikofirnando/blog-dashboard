import { adminActor, Workspace } from "../workspace";
import { listResources } from "@/server/services/resources";
import { ResourcePanel } from "../resource-panel";

export default async function Page() {
  const actor = await adminActor("taxonomy:manage");
  return (
    <Workspace actor={actor} title="Interview">
      <ResourcePanel kind="interviews" initial={await listResources("interviews", false)} />
    </Workspace>
  );
}
