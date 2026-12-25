import { notFound } from "next/navigation";
import { hasManagementPermission } from "@/server/auth/session";
import { schedulerFocus } from "@/lib/scheduler-input";
import { schedulerWorkspace } from "@/server/services/scheduler";
import { adminActor, Workspace } from "../workspace";
import { SchedulerPanel } from "./panel";

export default async function Page({ searchParams }: { searchParams: Promise<{ focus?: string; task?: string }> }) {
  const actor = await adminActor();
  if (!hasManagementPermission(actor, "scheduler:manage")) notFound();
  const selection = schedulerFocus.safeParse(await searchParams).data;
  const data = await schedulerWorkspace(actor, selection?.focus);
  return <Workspace actor={actor} title="Scheduler"><SchedulerPanel {...data} serverNow={new Date().toISOString()} focus={selection?.focus} taskId={selection?.task} /></Workspace>;
}
