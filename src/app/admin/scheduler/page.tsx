import { schedulerWorkspace } from "@/server/services/scheduler";
import { adminActor, Workspace } from "../workspace";
import { SchedulerPanel } from "./panel";

export default async function Page() {
  const actor = await adminActor("settings:manage");
  const data = await schedulerWorkspace(actor);
  return <Workspace actor={actor} title="Scheduler"><SchedulerPanel {...data} /></Workspace>;
}
