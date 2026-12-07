import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/surface";
import { hasPermission } from "@/server/auth/session";
import { dashboard } from "@/server/services/admin-workspace";
import { dateLabel } from "./client";
import { Workspace, adminActor } from "./workspace";

function BackupStatus({ label, entry }: { label: string; entry?: { status: "ok" | "failed"; finishedAt: string; offsiteConfigured: boolean } }) {
  return <div>
    <p>{label}</p>
    <strong className="block">{entry ? entry.status === "ok" ? "Berhasil" : "Gagal" : "Belum ada catatan"}</strong>
    {entry && <p className="text-sm text-muted">{dateLabel(entry.finishedAt)} · {entry.offsiteConfigured ? "Lokal & offsite" : "Lokal"}</p>}
  </div>;
}

const segments = { draft: "Draf", scheduled: "Terjadwal", published: "Terbit", archived: "Arsip" };
export default async function AdminPage() {
  const actor = await adminActor();
  const data = await dashboard(actor);
  return <Workspace actor={actor} title="Dashboard" actions={hasPermission(actor, "post:create") &&
    <Button asChild><Link href="/admin/posts/new">Tulis artikel</Link></Button>}>
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {Object.entries(segments).map(([status, label]) => <Link href={`/admin/posts?status=${status}`} key={status}>
        <Card className="flex flex-col gap-2 hover:border-accent"><span className="text-sm font-semibold text-muted">{label}</span>
          <strong className="font-display text-3xl tabular-nums">{data.summary.find((item) => item.status === status)?.count ?? 0}</strong>
        </Card>
      </Link>)}
    </div>
    <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(18rem,1fr)]">
      <Card className="space-y-4">
        <h2 className="font-display text-xl font-bold">Draf terakhir</h2>
        {data.drafts.length ? <ul className="divide-y divide-rule">{data.drafts.map((post) => <li key={post.id} className="flex flex-wrap justify-between gap-2 py-3">
          <Link href={`/admin/posts/${post.id}`} className="font-semibold text-accent hover:underline">{post.title}</Link>
          <span className="text-sm text-muted">{dateLabel(post.updatedAt.toISOString())}</span>
        </li>)}</ul> : <p className="text-sm text-muted">Belum ada draf.</p>}
      </Card>
      <Card className="space-y-4">
        <h2 className="font-display text-xl font-bold">Jadwal publikasi</h2>
        {data.scheduled.length ? <ul className="space-y-3">{data.scheduled.map((post) => <li key={post.id}>
          <Link href={`/admin/posts/${post.id}`} className="font-semibold text-accent hover:underline">{post.title}</Link>
          <p className="text-sm text-muted">{dateLabel(post.publishedAt?.toISOString() ?? null)}</p>
        </li>)}</ul> : <p className="text-sm text-muted">Belum ada artikel terjadwal.</p>}
      </Card>
    </div>
    {(data.pending !== null || actor.isSuperAdmin) && <Card className="grid gap-4 sm:grid-cols-3">
      {data.pending !== null && <p>Komentar menunggu <strong className="block">{data.pending}</strong></p>}
      {actor.isSuperAdmin && <>
        <p>Ruang kosong media <strong className="block">{data.disk === null ? "Tidak tersedia" : (data.disk / 2 ** 30).toFixed(1) + " GB"}</strong></p>
        <BackupStatus label="Backup terakhir" entry={data.backup?.run} />
        <BackupStatus label="Pemeriksaan backup terakhir" entry={data.backup?.check} />
      </>}
    </Card>}
  </Workspace>;
}
