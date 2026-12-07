import Link from "next/link";
import { notFound } from "next/navigation";
import { userId } from "@/lib/auth-input";
import { AuthError } from "@/server/auth/errors";
import { hasPermission } from "@/server/auth/session";
import { authorOptions } from "@/server/services/admin-workspace";
import { profileDetails } from "@/server/services/profile";
import { getPost, translationPartner } from "@/server/services/posts";
import { getTaxonomy, listTaxonomy } from "@/server/services/taxonomy";
import { siteUrl } from "@/server/services/public-blog";
import { adminActor, Workspace } from "../../workspace";
import { EditorScreen } from "./editor-screen";
import type { Saved } from "./model";

export async function EditorPage({ id, importId }: { id?: string; importId?: string }) {
  const actor = await adminActor(id ? undefined : "post:create");
  if (id && !userId.safeParse(id).success) notFound();
  let record: Awaited<ReturnType<typeof getPost>> | undefined;
  try { if (id) record = await getPost(actor, id); }
  catch (error) {
    if (error instanceof AuthError && [403, 404].includes(error.status)) notFound();
    throw error;
  }
  const rights = {
    create: hasPermission(actor, "post:create"), own: hasPermission(actor, "post:update:own"),
    any: hasPermission(actor, "post:update:any"), publish: hasPermission(actor, "post:publish"),
    remove: hasPermission(actor, "post:delete"), upload: hasPermission(actor, "media:upload"),
    taxonomy: hasPermission(actor, "taxonomy:manage"),
  };
  const [categories, series, authors, partner, profile] = await Promise.all([
    listTaxonomy("categories", undefined, 100), listTaxonomy("series", undefined, 100),
    rights.any ? authorOptions() : [], record ? translationPartner(actor, record) : undefined, profileDetails(actor.id),
  ]);
  if (record?.categoryId && !categories.some(({ id }) => id === record.categoryId)) {
    try { categories.push(await getTaxonomy("categories", record.categoryId)); }
    catch (error) {
      if (!(error instanceof AuthError) || error.status !== 404) throw error;
    }
  }
  const initial = record ? {
    ...record, updatedAt: record.updatedAt.toISOString(),
    publishedAt: record.publishedAt?.toISOString() ?? null, deletedAt: record.deletedAt?.toISOString() ?? null,
  } as Saved : undefined;

  return <Workspace actor={actor} title={id ? "Editor artikel" : "Tulis artikel"}>
    {importId && hasPermission(actor, "notion:import") && <p className="text-sm">
      <Link href={"/admin/import#impor-" + importId} className="text-accent underline">Lihat laporan impor Notion</Link>
    </p>}
    <EditorScreen key={id ?? "new"} actorId={actor.id} commentAuthor={{ id: actor.id, name: actor.name, avatar: profile?.avatarUrl ?? null }} rights={rights} initial={initial} siteBase={siteUrl("/")}
      categories={categories.map((row) => ({ id: row.id, label: "name" in row ? row.name : row.title }))}
      series={series.map((row) => ({ id: row.id, label: "title" in row ? row.title : row.name }))}
      authors={authors.filter((user) => user.active || user.id === record?.authorId).map((user) => ({ id: user.id, label: user.name }))}
      partner={partner && { id: partner.id, label: partner.title }} />
  </Workspace>;
}
