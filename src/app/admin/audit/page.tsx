import { readAudit } from "@/server/services/admin-workspace";
import { adminActor, Workspace } from "../workspace";
import { redactAuditMetadata } from "./audit-display";
import { AuditTable } from "./audit-table";

export default async function Page({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  await adminActor("super");
  const value = Number((await searchParams).page);
  const page = Number.isInteger(value) && value > 0 && value <= 10_000 ? value : 1;
  const logs = await readAudit(page);
  const hasNext = page < 10_000 && logs.length === 30 && (await readAudit(page + 1)).length > 0;
  const entries = logs.map(row => ({
    ...row,
    createdAt: row.createdAt.toISOString(),
    metadata: redactAuditMetadata(row.metadata),
  }));
  // Use the same request timestamp for SSR and hydration of relative day labels.
  // eslint-disable-next-line react-hooks/purity
  const now = Date.now();
  return <Workspace title="Audit log">
    <AuditTable key={page} entries={entries} page={page} hasNext={hasNext} now={now} />
  </Workspace>;
}
