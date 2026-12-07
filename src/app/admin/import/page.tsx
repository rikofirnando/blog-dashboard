import { importHistoryCounts, listImportHistory } from "@/server/services/notion-import";
import { adminActor, Workspace } from "../workspace";
import { ImportPanel } from "./panel";

export default async function ImportPage() {
  const actor = await adminActor("notion:import");
  const [jobs, counts] = await Promise.all([listImportHistory(actor), importHistoryCounts(actor)]);
  return <Workspace actor={actor} title="Import">
    <ImportPanel counts={counts} initial={jobs.map(({ createdAt, ...job }) => ({ ...job, createdAt: createdAt.toISOString() }))} />
  </Workspace>;
}
