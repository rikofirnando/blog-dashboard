import { Eye, Pencil, PenLine } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/surface";
import { profileArticleQuery } from "@/lib/auth-input";
import { rolePresets } from "@/lib/permissions";
import { hasPermission } from "@/server/auth/session";
import { profileArticles, profileDetails } from "@/server/services/profile";
import { dateLabel } from "../client";
import { adminActor, Workspace } from "../workspace";
import { ProfileForm } from "./profile-form";

const statuses = [
  ["published", "Terbit"], ["scheduled", "Terjadwal"], ["draft", "Draf"], ["archived", "Arsip"],
] as const;

export default async function ProfilePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const actor = await adminActor();
  const query = await searchParams;
  const parsed = profileArticleQuery.safeParse(query);
  const defaults = profileArticleQuery.parse({});
  const requested = parsed.success ? parsed.data : defaults;
  const tab = query.tab === "security" ? "security"
    : query.tab === "articles" || (query.tab == null && (query.status != null || query.page != null)) ? "articles" : "profile";
  const explicitStatus = statuses.some(([value]) => value === query.status);
  const [profile, initialArticles] = await Promise.all([
    profileDetails(actor.id),
    tab === "articles" ? profileArticles(actor.id, explicitStatus ? requested : defaults) : undefined,
  ]);
  if (!profile) notFound();
  const status = initialArticles && !explicitStatus
    ? statuses.find(([value]) => initialArticles.counts[value] > 0)?.[0] ?? defaults.status
    : requested.status;
  const page = explicitStatus ? requested.page : 1;
  const articles = initialArticles && status !== defaults.status && !explicitStatus
    ? await profileArticles(actor.id, { status, page })
    : initialArticles;
  const role = actor.isSuperAdmin ? "Super Admin" :
    Object.entries(rolePresets).find(([, grants]) => grants.length === actor.permissions.length &&
      grants.every((grant) => hasPermission(actor, grant)))?.[0] ?? (actor.permissions.length ? "Peran kustom" : "Pengguna");
  const canEdit = hasPermission(actor, "post:update:own") || hasPermission(actor, "post:update:any");
  const canWrite = hasPermission(actor, "post:create");
  const pageHref = (page: number) => `/admin/profile?tab=articles&status=${status}&page=${page}`;
  const statusLabel = statuses.find(([value]) => value === status)?.[1];
  const dateKind = status === "published" ? "Terbit" : status === "scheduled" ? "Jadwal" : "Diubah";

  return <Workspace title="Profil saya">
    <ProfileForm role={role} tab={tab} initial={{
      ...profile, createdAt: profile.createdAt.toISOString(), name: actor.name, email: actor.email,
      isSuperAdmin: actor.isSuperAdmin, totpEnabled: actor.totpEnabled,
    }}>
      {articles && <Card className="min-w-0 space-y-4 p-5 sm:p-5">
        <h2 className="font-display text-xl font-bold">Artikel saya</h2>
        <nav aria-label="Status artikel saya" className="flex flex-wrap gap-2">
          {statuses.map(([value, label]) => <Button key={value} asChild variant="outline"
            className={`h-10 rounded-lg ${status === value ? "border-accent text-accent" : "text-muted"}`}>
            <Link href={`/admin/profile?tab=articles&status=${value}`} aria-current={status === value ? "page" : undefined} scroll={false}>
              {label} <span className="text-xs tabular-nums">{articles.counts[value] ?? 0}</span>
            </Link>
          </Button>)}
        </nav>
        {articles.rows.length ? <ul className="divide-y divide-rule">
          {articles.rows.map((post) => <li key={post.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 break-words">
              <p className="font-semibold [overflow-wrap:anywhere]">{post.title}</p>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
                <span className="rounded-md border border-rule bg-paper px-2 py-0.5 text-xs font-semibold">{statusLabel}</span>
                {post.category && <span>{post.category}</span>}
                <span>{dateKind}: {dateLabel(post.date?.toISOString() ?? null)}</span>
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <Button asChild variant="ghost" className="h-10 rounded-lg">
                <Link href={status === "published" ? `/p/${post.permalink}` : `/preview/article/${post.id}`}
                  target="_blank" rel="noopener noreferrer" aria-label={`Lihat ${post.title}`}>
                  <Eye size={16} aria-hidden="true" />Lihat
                </Link>
              </Button>
              {canEdit && <Button asChild variant="outline" className="h-10 rounded-lg">
                <Link href={`/admin/posts/${post.id}`} aria-label={`Edit ${post.title}`}>
                  <Pencil size={16} aria-hidden="true" />Edit
                </Link>
              </Button>}
            </div>
          </li>)}
        </ul> : <div className="space-y-3 rounded-lg bg-paper p-4">
          <p className="text-sm text-muted">Tidak ada artikel pada status ini.</p>
          {canWrite && <Button asChild className="h-10 rounded-lg">
            <Link href="/admin/posts/new"><PenLine size={16} aria-hidden="true" />Tulis artikel</Link>
          </Button>}
        </div>}
        {articles.pages > 1 && <nav aria-label="Halaman artikel saya" className="flex flex-wrap items-center gap-2">
          {page > 1 && <Button asChild variant="outline" className="h-10 rounded-lg"><Link href={pageHref(page - 1)} scroll={false}>Sebelumnya</Link></Button>}
          {page < articles.pages && <Button asChild variant="outline" className="h-10 rounded-lg"><Link href={pageHref(page + 1)} scroll={false}>Berikutnya</Link></Button>}
        </nav>}
      </Card>}
    </ProfileForm>
  </Workspace>;
}
