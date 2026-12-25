import Link from "next/link";
import { moderationQuery } from "@/lib/public-input";
import { commentSettings, moderationList, moderationTotals } from "@/server/services/comments";
import { adminActor, Workspace } from "../workspace";
import { Card } from "@/components/ui/surface";
import { Icon } from "@/components/ui/icon";
import { ModerationPanel } from "./panel";

export default async function Page({ searchParams }: { searchParams: Promise<{ status?: string; page?: string; focus?: string }> }) {
  const actor = await adminActor("comment:moderate");
  const parsed = moderationQuery.safeParse(await searchParams);
  const filters = parsed.success ? parsed.data : moderationQuery.parse({});
  const [{ rows, offset, hasNext }, settings, totals] = await Promise.all([moderationList(filters), commentSettings(), moderationTotals()]);
  const counts = Object.fromEntries(totals.map(({ status, total }) => [status, total]));
  return <Workspace actor={actor} title="Moderasi komentar">
    <ModerationPanel summary={<div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      {([
        ["Total Komentar", totals.reduce((sum, row) => sum + row.total, 0), "comment", "all"],
        ["Menunggu Moderasi", counts.pending ?? 0, "history", "pending"],
        ["Disetujui", counts.approved ?? 0, "check", "approved"],
        ["Ditolak / Spam", (counts.rejected ?? 0) + (counts.spam ?? 0), "lock", null],
      ] as const).map(([label, total, icon, status]) => <Card key={label}>
        <dl><dt className="flex items-center gap-2 text-sm text-muted"><Icon name={icon} />{status ? <Link href={`?status=${status}`} className="hover:underline focus-visible:outline-focus">{label}</Link> : label}</dt>
        <dd className="mt-2 text-2xl font-bold text-accent">{total}</dd></dl>
      </Card>)}
    </div>} total={totals.reduce((sum, row) => sum + row.total, 0)} key={`${filters.status}-${filters.page}-${filters.focus ?? ""}`} rows={rows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() }))} settings={settings} {...filters} offset={offset} hasNext={hasNext} />
  </Workspace>;
}
