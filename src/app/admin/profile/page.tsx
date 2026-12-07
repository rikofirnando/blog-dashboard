import Link from "next/link";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/surface";
import { profileArticleQuery } from "@/lib/auth-input";
import { rolePresets } from "@/lib/permissions";
import { hasPermission } from "@/server/auth/session";
import { profileArticles, profileDetails } from "@/server/services/profile";
import { dateLabel } from "../client";
import { RowAction } from "../data-controls";
import { adminActor, Workspace } from "../workspace";
import { ProfileForm } from "./profile-form";

const statuses = [
  ["published", "Terbit"], ["scheduled", "Terjadwal"], ["draft", "Draf"], ["archived", "Arsip"],
] as const;

export default async function ProfilePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const actor = await adminActor();
  const parsed = profileArticleQuery.safeParse(await searchParams);
  const { status, page } = parsed.success ? parsed.data : profileArticleQuery.parse({});
  const [profile, articles] = await Promise.all([profileDetails(actor.id), profileArticles(actor.id, { status, page })]);
  if (!profile) notFound();
  const role = actor.isSuperAdmin ? "Super Admin" :
    Object.entries(rolePresets).find(([, grants]) => grants.length === actor.permissions.length &&
      grants.every((grant) => hasPermission(actor, grant)))?.[0] ?? (actor.permissions.length ? "Peran kustom" : "Pengguna");
  const canEdit = hasPermission(actor, "post:update:own") || hasPermission(actor, "post:update:any");
  const pageHref = (page: number) => `/admin/profile?status=${status}&page=${page}`;
  return <Workspace actor={actor} title="Profil saya">
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(16rem,1fr)_minmax(0,2fr)] lg:grid-rows-[auto_1fr]">
      <ProfileForm role={role} initial={{
        ...profile, createdAt: profile.createdAt.toISOString(), name: actor.name, email: actor.email,
        isSuperAdmin: actor.isSuperAdmin, totpEnabled: actor.totpEnabled,
      }}>
        <Card className="min-w-0 space-y-4 lg:col-start-2 lg:row-span-2">
          <h2 className="font-display text-xl font-bold">Artikel saya</h2>
          <nav aria-label="Status artikel saya" className="flex flex-wrap gap-1">
            {statuses.map(([value, label]) => <Button key={value} asChild variant="ghost"
              className={`rounded-full border ${status === value ? "border-accent text-accent" : "border-rule text-muted"}`}>
              <Link href={`/admin/profile?status=${value}`} aria-current={status === value ? "page" : undefined} scroll={false}>
                {label} <span className="rounded-full bg-paper px-2 text-xs tabular-nums">{articles.counts[value] ?? 0}</span>
              </Link>
            </Button>)}
          </nav>
          {articles.rows.length ? <ul className="divide-y divide-rule">
            {articles.rows.map((post) => <li key={post.id} className="flex items-center justify-between gap-2 py-3">
              <div className="min-w-0 break-words">
                <p className="font-semibold">{post.title}</p>
                <p className="mt-1 text-sm text-muted">{post.category ?? "Tanpa kategori"} · {dateLabel(post.date.toISOString())}</p>
              </div>
              <div className="flex shrink-0 gap-1">
                <RowAction icon="preview" label={`Lihat ${post.title}`} newTab
                  href={status === "published" ? `/p/${post.permalink}` : `/preview/article/${post.id}`} />
                {canEdit && <RowAction icon="edit" label={`Edit ${post.title}`} href={`/admin/posts/${post.id}`} />}
              </div>
            </li>)}
          </ul> : <p className="rounded-lg bg-paper p-4 text-sm text-muted">Tidak ada artikel pada status ini.</p>}
          {articles.pages > 1 && <nav aria-label="Halaman artikel saya" className="flex items-center gap-2">
            {page > 1 && <Button asChild variant="outline"><Link href={pageHref(page - 1)} scroll={false}>Sebelumnya</Link></Button>}
            {page < articles.pages && <Button asChild variant="outline"><Link href={pageHref(page + 1)} scroll={false}>Berikutnya</Link></Button>}
          </nav>}
        </Card>
      </ProfileForm>
    </div>
  </Workspace>;
}
