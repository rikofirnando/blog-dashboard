import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Table } from "@/components/ui/surface";
import { readAudit } from "@/server/services/admin-workspace";
import { dateLabel } from "../client";
import { adminActor, Workspace } from "../workspace";

export default async function Page({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  await adminActor("super");
  const value = Number((await searchParams).page);
  const page = Number.isInteger(value) && value > 0 && value <= 10_000 ? value : 1;
  const logs = await readAudit(page);
  return <Workspace title="Audit log">
    <Table><thead data-tour="audit-table"><tr><th>Waktu</th><th>Aktor</th><th>Aksi</th><th>Target</th><th>Detail</th></tr></thead>
      <tbody>{logs.map((row) => <tr key={row.id}>
        <td className="whitespace-nowrap">{dateLabel(row.createdAt.toISOString())}</td>
        <td>{row.actor ?? "Sistem"}</td><td>{row.action}</td><td>{row.targetType} {row.targetId}</td>
        <td><details><summary>Lihat</summary><pre className="mt-2 max-w-xs whitespace-pre-wrap break-all">{JSON.stringify(row.metadata, null, 2)}</pre></details></td>
      </tr>)}</tbody>
    </Table>
    {!logs.length && <p className="text-muted">Belum ada catatan di halaman ini.</p>}
    <div data-tour="audit-pagination" className="flex gap-2">
      {page > 1 && <Button asChild variant="outline"><Link href={`?page=${page - 1}`}>Sebelumnya</Link></Button>}
      {logs.length === 30 && <Button asChild variant="outline"><Link href={`?page=${page + 1}`}>Berikutnya</Link></Button>}
    </div>
  </Workspace>;
}
