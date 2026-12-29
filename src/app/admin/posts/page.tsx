import { DashboardLoading } from "../ui/dashboard-loading";
import { SingleSelect } from "@/components/ui/single-select";
import { Suspense } from "react";
import Link from "next/link";
import { Pagination } from "@/components/ui/pagination";
import { PAGE_SIZE, paginate } from "@/lib/pagination";
import { Button } from "@/components/ui/button";
import { postListInput } from "@/lib/article-input";
import { hasPermission } from "@/server/auth/session";
import { authorOptions } from "@/server/services/admin-workspace";
import { countPosts, countPostTabs, listPosts } from "@/server/services/posts";
import { listTaxonomy } from "@/server/services/taxonomy";
import { CollectionError } from "../ui/feedback";
import { adminActor, Workspace } from "../workspace";
import { TabPanel } from "../ui/animated-tabs";
import { PostFilters, PostStatusTabs } from "./post-filters";
import { PostsTable } from "./posts-table";

const statuses = [
  ["", "Semua", "All"], ["published", "Terbit", "Published"], ["scheduled", "Terjadwal", "Scheduled"],
  ["draft", "Draf", "Draft"], ["archived", "Arsip", "Archived"],
] as const;

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const actor = await adminActor();
  const params = Object.fromEntries(Object.entries(await searchParams).filter((entry): entry is [string, string] => typeof entry[1] === "string" && !!entry[1]));
  const parsed = postListInput.safeParse({ ...params, page: 1, limit: PAGE_SIZE });
  const filter = parsed.success ? parsed.data : postListInput.parse({});
  const view = params.view === "grid" ? "grid" : "list";
  return <Workspace title={filter.trash === "true" ? "Sampah artikel" : "Artikel"}>
    <Suspense fallback={<DashboardLoading bodyOnly page="posts" grid={view === "grid"} />}>
      <ArticleCollection actor={actor} params={params} filter={filter} view={view} />
    </Suspense>
  </Workspace>;
}

async function ArticleCollection({ actor, params, filter, view }: {
  actor: Awaited<ReturnType<typeof adminActor>>; params: Record<string, string>;
  filter: ReturnType<typeof postListInput.parse>; view: "list" | "grid";
}) {
  const trash = filter.trash === "true";
  const data = await (async () => {
    const [cats, authors, total, counts] = await Promise.all([
      listTaxonomy("categories", undefined, 100), authorOptions(), countPosts(actor, filter),
      countPostTabs(actor),
    ]);
    const { current } = paginate(total, params.page);
    const rows = await listPosts(actor, { ...filter, page: current, limit: PAGE_SIZE });
    return { cats, authors, total, counts, current, rows };
  })().catch(() => null);
  if (!data) return <CollectionError page="posts" message="Daftar artikel gagal dimuat." englishMessage="Could not load articles." />;
  const { cats, authors, total, counts, current, rows } = data;
  const trashQuery = new URLSearchParams(params);
  trashQuery.delete("page");
  trashQuery.delete("status");
  trashQuery.set("trash", "true");
  const statusTabs = [...statuses.map(([status, label, englishLabel]) => {
    const query = new URLSearchParams(params);
    query.delete("page");
    query.delete("trash");
    if (status) query.set("status", status);
    else query.delete("status");
    return { id: status, label, englishLabel, href: "/admin/posts?" + query, active: !trash && status === (filter.status ?? ""),
      count: counts[status || "all"] };
  }), {
    id: "trash", label: "Sampah", englishLabel: "Trash", active: trash, count: counts.trash,
    href: "/admin/posts?" + trashQuery,
  }];
  const query = new URLSearchParams(params);
  query.delete("view");
  const filters = query.toString();
  const withoutRelation = new URLSearchParams(params);
  withoutRelation.delete("tagId");
  withoutRelation.delete("seriesId");
  withoutRelation.delete("page");
  const pageLink = (page: number) => "?" + new URLSearchParams({ ...params, page: String(page) });
  const activeFilters = [
    { id: "status", label: statuses.find(([status]) => status === filter.status)?.[1] },
    { id: "categoryId", label: cats.flatMap(category => category.id === filter.categoryId && "name" in category ? [category.name] : [])[0] },
    { id: "authorId", label: authors.find(author => author.id === filter.authorId)?.name },
    { id: "language", label: filter.language === "id" ? "Indonesia" : filter.language === "en" ? "English" : undefined },
    { id: "permalink", label: filter.permalink },
  ].flatMap(({ id, label }) => label ? [{ id, label }] : []);
  const hasFilters = Boolean(filter.q || filter.status || filter.categoryId || filter.authorId || filter.language || filter.tagId || filter.seriesId || filter.permalink);
  return <>
    <PostStatusTabs items={statusTabs} />
    <TabPanel group="posts-status" value={trash ? "trash" : filter.status ?? ""}>
    <PostFilters filterFormKey={[trash, filter.status, filter.categoryId, filter.authorId, filter.language, filter.permalink].join(":")}
      activeFilters={activeFilters} q={filter.q} sort={filter.sort} view={view} canCreate={hasPermission(actor, "post:create")}>
      <label className="grid gap-1.5 text-xs font-medium text-muted">Status<SingleSelect variant="surface" className="grid min-w-0 font-medium" name="status" aria-label="Status" defaultValue={filter.status ?? ""}><option value="">Semua</option>
        {Object.entries({ draft: "Draf", scheduled: "Terjadwal", published: "Terbit", archived: "Arsip" }).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </SingleSelect></label>
      <label className="grid gap-1.5 text-xs font-medium text-muted">Kategori<SingleSelect variant="surface" className="grid min-w-0 font-medium" name="categoryId" aria-label="Kategori"
        searchable defaultValue={filter.categoryId ?? ""}><option value="">Semua</option>
        {cats.map((category) => <option key={category.id} value={category.id}>{"name" in category ? category.name : ""}</option>)}</SingleSelect></label>
      <label className="grid gap-1.5 text-xs font-medium text-muted">Penulis<SingleSelect variant="surface" className="grid min-w-0 font-medium" name="authorId" aria-label="Penulis"
        searchable defaultValue={filter.authorId ?? ""}><option value="">Semua</option>
        {authors.map((user) => <option key={user.id} value={user.id}>{user.name}</option>)}</SingleSelect></label>
      <label className="grid gap-1.5 text-xs font-medium text-muted">Bahasa<SingleSelect variant="surface" className="grid min-w-0 font-medium" name="language" aria-label="Bahasa" defaultValue={filter.language ?? ""}><option value="">Semua</option>
        <option value="id">Indonesia</option><option value="en">English</option></SingleSelect></label>
    </PostFilters>
    {(filter.tagId || filter.seriesId) && <Button asChild variant="outline">
      <Link href={"/admin/posts?" + withoutRelation}>Hapus filter taksonomi</Link>
    </Button>}
    <PostsTable total={total} trashTotal={counts.trash} filters={filters} rows={rows.map((row) => ({ ...row, updatedAt: row.updatedAt.toISOString() }))}
      authors={Object.fromEntries(authors.map((user) => [user.id, user.name]))}
      categories={Object.fromEntries(cats.map((row) => [row.id, "name" in row ? row.name : ""]))}
      hasFilters={hasFilters} canCreate={hasPermission(actor, "post:create")} canDelete={hasPermission(actor, "post:delete")} canPublish={hasPermission(actor, "post:publish")} trash={trash} view={view} actorId={actor.id}
      editAny={hasPermission(actor, "post:update:any")} editOwn={hasPermission(actor, "post:update:own")} />
    {total > 0 && <Pagination total={total} page={current} itemLabel="artikel" href={pageLink} />}
    </TabPanel>
  </>;
}
