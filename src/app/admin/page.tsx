import { DashboardLoading } from "./ui/dashboard-loading";
import Link from "next/link";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { Icon, type IconName } from "@/components/ui/icon";
import { Card } from "@/components/ui/surface";
import { hasManagementPermission, hasPermission, type Actor } from "@/server/auth/session";
import { dashboard } from "@/server/services/admin-workspace";
import { dateLabel } from "./client";
import { OverviewError, OverviewText } from "./overview-state";
import { StatusBadge } from "./status-badge";
import { PublicationCountdown } from "./publication-countdown";
import { Workspace, adminActor } from "./workspace";

const number = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 });

function BackupStatus({ label, entry }: { label: string; entry?: { status: "ok" | "failed"; finishedAt: string; offsiteConfigured: boolean } }) {
  return <Card>
    <p className="text-sm text-muted">{label}</p>
    <div className="my-2"><StatusBadge tone={!entry ? "amber" : entry.status === "ok" ? "green" : "red"}>
      {entry ? entry.status === "ok" ? "Berhasil" : "Gagal" : "Belum ada catatan"}
    </StatusBadge></div>
    {entry && <p className="text-xs text-muted">{dateLabel(entry.finishedAt)} · {entry.offsiteConfigured ? "Lokal & offsite" : "Lokal"}</p>}
  </Card>;
}

function Metric({ label, value, icon, href }: { label: string; value: number; icon: IconName; href?: string }) {
  const content = <Card className="h-full space-y-2 p-4 sm:p-4">
    <p className="flex items-start gap-2 break-words text-sm font-semibold text-muted"><span className="shrink-0 text-accent"><Icon name={icon} /></span>{label}</p>
    <strong className="block font-display text-2xl tabular-nums">{number.format(value)}</strong>
  </Card>;
  return href ? <Link className="block rounded-card focus-visible:outline-focus hover:[&>section]:border-accent motion-safe:transition-colors"
    href={href}>{content}</Link> : content;
}

const segments = [
  ["draft", "Draf", "compose"], ["scheduled", "Terjadwal", "calendar"],
  ["published", "Terbit", "publish"], ["archived", "Arsip", "archive"],
] as const;

export default async function AdminPage() {
  const actor = await adminActor();
  return <Workspace title="Dashboard">
    <Suspense fallback={<DashboardLoading bodyOnly page="dashboard" />}>
      <DashboardOverview actor={actor} />
    </Suspense>
  </Workspace>;
}

async function DashboardOverview({ actor }: { actor: Actor }) {
  const data = await dashboard(actor).catch(() => null);
  if (!data) return <OverviewError page="dashboard" />;
  const today = new Intl.DateTimeFormat("id-ID", { dateStyle: "full", timeZone: "Asia/Jakarta" }).format();
  const canSchedule = hasPermission(actor, "post:publish") && hasManagementPermission(actor, "scheduler:manage");
  const canWrite = hasPermission(actor, "post:create");
  return <div className="min-w-0 space-y-6">
    <Card className="flex flex-wrap items-end justify-between gap-4 p-4 sm:p-5 bg-gradient-to-br from-[var(--color-hover)] to-card">
      <div>
        <p className="text-sm text-muted">{today} · WIB</p>
        <h2 className="mt-1 break-words font-display text-2xl font-bold sm:text-3xl">Halo, {actor.name}</h2>
        <p className="mt-2 text-sm text-muted">{data.scheduled.length ? "Ada artikel dalam jadwal publikasi." : "Belum ada artikel terjadwal."}
          {data.backup?.run && (data.backup.run.status === "ok" ? " Backup terakhir berhasil." : " Backup terakhir gagal.")}</p>
      </div>
      <div data-tour="dashboard-quick-actions" className="flex flex-wrap gap-2">
        {canWrite && <Button asChild className="min-h-11"><Link href="/admin/posts/new"><Icon name="plus" />Tulis Artikel</Link></Button>}
        {hasPermission(actor, "media:upload") && <Button asChild variant="outline" className="min-h-11"><Link href="/admin/media?upload=true"><Icon name="publish" />Unggah Media</Link></Button>}
        <Button asChild variant="outline" className="min-h-11"><Link href="/" target="_blank" rel="noopener noreferrer">Lihat Blog Publik<Icon name="external" /></Link></Button>
      </div>
    </Card>
    <section data-tour="dashboard-kpi" className="space-y-3" aria-labelledby="dashboard-overview-title">
      <h2 id="dashboard-overview-title" className="font-display text-lg font-semibold">
        <OverviewText id="Ringkasan publikasi" en="Publication overview" />
      </h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        <Metric label="Total Views" icon="preview" value={data.views} href="/admin/stats" />
        {segments.map(([status, label, icon]) => <Metric key={status} label={label} icon={icon}
          href={`/admin/posts?status=${status}`} value={data.summary.find((item) => item.status === status)?.count ?? 0} />)}
      </div>
    </section>
    {(data.pending !== null || data.feedback !== null || data.ads !== null || data.approvals !== null) && <section className="space-y-3" aria-labelledby="dashboard-inbox-title">
      <h2 id="dashboard-inbox-title" className="font-display text-lg font-semibold">
        <OverviewText id="Antrean moderasi dan pengajuan" en="Moderation and requests" />
      </h2>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {data.pending !== null && <Metric label="Komentar Menunggu" icon="comment" value={data.pending} href="/admin/comments" />}
        {data.feedback !== null && <Metric label="Feedback Baru" icon="mail" value={data.feedback} href="/admin/feedback" />}
        {data.ads !== null && <Metric label="Pengajuan Iklan" icon="megaphone" value={data.ads} href="/admin/ads?tab=requests" />}
        {data.approvals !== null && <Metric label="Pending Approval User" icon="person" value={data.approvals} href="/admin/users?tab=approval" />}
      </div>
    </section>}
    <div data-tour="dashboard-activity" className="grid gap-4 md:grid-cols-2 [&>section]:min-w-0 [&>section]:p-4 sm:[&>section]:p-5">
      <Card className="space-y-3">
        <h2 className="font-display text-lg font-semibold">Draf Terakhir</h2>
        {data.drafts.length ? <ul className="divide-y divide-rule">{data.drafts.map((post) => <li key={post.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
          <div className="min-w-0"><Link href={`/admin/posts/${post.id}`} className="break-words font-semibold text-accent hover:underline focus-visible:outline-focus">{post.title}</Link>
            <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
              {post.category && <span className="rounded-full border border-rule bg-paper px-2 py-0.5">{post.category}</span>}
              {dateLabel(post.updatedAt.toISOString())}
            </p></div>
          {(hasPermission(actor, "post:update:any") || post.authorId === actor.id && hasPermission(actor, "post:update:own")) &&
            <Button asChild variant="ghost"><Link href={`/admin/posts/${post.id}`} aria-label={"Edit " + post.title}><Icon name="edit" />Edit</Link></Button>}
        </li>)}</ul> : <p data-testid="dashboard-drafts-empty" className="text-sm text-muted">Belum ada draf.</p>}
      </Card>
      <Card className="space-y-3">
        <h2 className="font-display text-lg font-semibold">Jadwal Publikasi</h2>
        {data.scheduled.length ? <ul className="divide-y divide-rule">{data.scheduled.map((post) => <li key={post.id} className="py-2">
          <Link href={`/admin/posts/${post.id}`} className="min-w-0 break-words font-semibold text-accent hover:underline focus-visible:outline-focus">{post.title}</Link>
          <p className="flex flex-wrap gap-2 text-sm text-muted">{dateLabel(post.publishedAt?.toISOString() ?? null)}
            {post.publishedAt && <PublicationCountdown at={post.publishedAt.toISOString()} />}</p>
        </li>)}</ul> : <div className="space-y-2"><p className="text-sm text-muted">Belum ada artikel terjadwal.</p>
          {canSchedule && <Button asChild variant="outline" className="min-h-11"><Link href="/admin/scheduler"><Icon name="calendar" />Jadwalkan Artikel</Link></Button>}
        </div>}
      </Card>
      <Card className="space-y-3 md:col-span-2">
        <h2 className="font-display text-lg font-semibold">Artikel Terpopuler</h2>
        {data.popular.length ? <ol className="divide-y divide-rule">{data.popular.map((post) => <li key={post.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
          <Link href={`/p/${post.permalink}`} className="min-w-0 break-words font-semibold text-accent hover:underline focus-visible:outline-focus">{post.title}</Link>
          <p className="flex gap-3 text-sm tabular-nums text-muted"><span>{number.format(post.views)} views</span><span>{number.format(post.reactions)} reaksi</span></p>
        </li>)}</ol> : <p className="text-sm text-muted">Belum ada artikel terbit.</p>}
      </Card>
    </div>
    {(data.disk || actor.isSuperAdmin) && <section className="space-y-3">
      <h2 className="font-display text-lg font-semibold">Status Sistem &amp; Penyimpanan</h2>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 [&>section]:p-4">
        {data.disk && <Card>
          <p className="text-sm text-muted">{data.disk.free === null ? "Ukuran media tersimpan" : "Ruang Kosong Media"}</p>
          <strong className="block">{number.format((data.disk.free ?? data.disk.mediaSize ?? 0) / 2 ** 30)} GB</strong>
          {data.disk.total && data.disk.free !== null ? <progress className="mt-2 w-full accent-accent" aria-label="Ruang kosong media"
            value={data.disk.free} max={data.disk.total} /> : null}
        </Card>}
        {actor.isSuperAdmin && <>
          <BackupStatus label="Backup Terakhir" entry={data.backup?.run} />
          <BackupStatus label="Pemeriksaan Backup Terakhir" entry={data.backup?.check} />
        </>}
      </div>
    </section>}
  </div>;
}
