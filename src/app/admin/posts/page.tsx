import Link from "next/link";
import { Pagination } from "@/components/ui/pagination";
import { PAGE_SIZE, paginate } from "@/lib/pagination";
import { Button } from "@/components/ui/button";
import { postListInput } from "@/lib/article-input";
import { hasPermission } from "@/server/auth/session";
import { authorOptions } from "@/server/services/admin-workspace";
import { countPosts, listPosts } from "@/server/services/posts";
import { listTaxonomy } from "@/server/services/taxonomy";
import { field } from "../client";
import { adminActor, Workspace } from "../workspace";
import { PostFilters } from "./post-filters";
import { PostsTable } from "./posts-table";

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const actor = await adminActor();
  const params = Object.fromEntries(Object.entries(await searchParams).filter((entry): entry is [string, string] => typeof entry[1] === "string" && !!entry[1]));
  const parsed = postListInput.safeParse({ ...params, page: 1, limit: PAGE_SIZE });
  const filter = parsed.success ? parsed.data : postListInput.parse({});
  const [cats, authors, total] = await Promise.all([listTaxonomy("categories", undefined, 100), authorOptions(), countPosts(actor, filter)]);
  const { current } = paginate(total, params.page);
  const rows = await listPosts(actor, { ...filter, page: current, limit: PAGE_SIZE });
  const query = new URLSearchParams(params);
  query.delete("view");
  const filters = query.toString();
  const trash = filter.trash === "true";
  const withoutRelation = new URLSearchParams(params);
  withoutRelation.delete("tagId");
  withoutRelation.delete("seriesId");
  withoutRelation.delete("page");
  const pageLink = (page: number) => "?" + new URLSearchParams({ ...params, page: String(page) });
  const view = params.view === "grid" ? "grid" : "list";
  return <Workspace actor={actor} title={trash ? "Trash artikel" : "Artikel"}>
    <PostFilters key={[trash, filter.status, filter.categoryId, filter.authorId, filter.language, filter.permalink].join(":")}
      q={filter.q} sort={filter.sort} view={view} trash={trash} canCreate={hasPermission(actor, "post:create")}>
      <label>Status<select className={field} name="status" aria-label="Status" defaultValue={filter.status ?? ""}><option value="">Semua</option>
        {Object.entries({ draft: "Draf", scheduled: "Terjadwal", published: "Terbit", archived: "Arsip" }).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select></label>
      <label>Kategori<select className={field} name="categoryId" aria-label="Kategori" defaultValue={filter.categoryId ?? ""}><option value="">Semua</option>
        {cats.map((category) => <option key={category.id} value={category.id}>{"name" in category ? category.name : ""}</option>)}</select></label>
      <label>Penulis<select className={field} name="authorId" aria-label="Penulis" defaultValue={filter.authorId ?? ""}><option value="">Semua</option>
        {authors.map((user) => <option key={user.id} value={user.id}>{user.name}</option>)}</select></label>
      <label>Bahasa<select className={field} name="language" aria-label="Bahasa" defaultValue={filter.language ?? ""}><option value="">Semua</option>
        <option value="id">Indonesia</option><option value="en">English</option></select></label>
    </PostFilters>
    {(filter.tagId || filter.seriesId) && <Button asChild variant="outline">
      <Link href={"/admin/posts?" + withoutRelation}>Hapus filter taksonomi</Link>
    </Button>}
    <PostsTable total={total} filters={filters} rows={rows.map((row) => ({ ...row, updatedAt: row.updatedAt.toISOString() }))}
      authors={Object.fromEntries(authors.map((user) => [user.id, user.name]))}
      categories={Object.fromEntries(cats.map((row) => [row.id, "name" in row ? row.name : ""]))}
      canDelete={hasPermission(actor, "post:delete")} canPublish={hasPermission(actor, "post:publish")} trash={trash} view={view} actorId={actor.id}
      editAny={hasPermission(actor, "post:update:any")} editOwn={hasPermission(actor, "post:update:own")} />
    <Pagination total={total} page={current} itemLabel="artikel" href={pageLink} />
  </Workspace>;
}
