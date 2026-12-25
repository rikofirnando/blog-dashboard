import Link from "next/link";
import { Button } from "@/components/ui/button";
import { postListInput } from "@/lib/article-input";
import { exportFilters } from "@/lib/export-input";
import { countPosts, listPosts } from "@/server/services/posts";
import { listTaxonomy } from "@/server/services/taxonomy";
import { adminActor, Workspace } from "../workspace";
import { ExportPanel } from "./panel";

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const actor = await adminActor();
  const query = await searchParams;
  const filters = exportFilters.safeParse(Object.fromEntries(Object.entries(query).filter(([, value]) =>
    typeof value === "string" && value.trim()))).data ?? {};
  const filter = postListInput.parse({ ...filters, page: postListInput.shape.page.safeParse(query.page).data });
  const [posts, categories, total] = await Promise.all([
    listPosts(actor, filter), listTaxonomy("categories", undefined, 1000), countPosts(actor, filter),
  ]);
  const firstIndex = (filter.page - 1) * filter.limit;
  const pageLink = (page: number) => {
    const params = new URLSearchParams({ page: String(page) });
    for (const [key, value] of Object.entries(filters)) if (value) params.set(key, value);
    return "?" + params;
  };

  return <Workspace actor={actor} title="Export">
    <ExportPanel key={JSON.stringify(filters)} filters={filters} total={total} firstIndex={firstIndex}
      categories={categories.flatMap((row) => "name" in row ? [{ id: row.id, name: row.name }] : [])}
      rows={posts.map(({ id, title, permalink, status, categoryId, language, updatedAt }) =>
        ({ id, title, permalink, status, categoryId, language, updatedAt: updatedAt.toISOString() }))} />
    <div className="flex gap-2">
      {filter.page > 1 && <Button variant="outline" asChild><Link href={pageLink(filter.page - 1)}>Sebelumnya</Link></Button>}
      {total > firstIndex + posts.length && <Button variant="outline" asChild><Link href={pageLink(filter.page + 1)}>Berikutnya</Link></Button>}
    </div>
  </Workspace>;
}
