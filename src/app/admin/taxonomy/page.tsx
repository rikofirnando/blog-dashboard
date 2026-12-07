import { taxonomyWorkspaceQuery } from "@/lib/article-input";
import { hasPermission } from "@/server/auth/session";
import { isTaxonomyEmpty, taxonomyWorkspace } from "@/server/services/taxonomy";
import { adminActor, Workspace } from "../workspace";
import { TaxonomyPanel } from "./panel";

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const actor = await adminActor();
  const { tab, q, sort } = taxonomyWorkspaceQuery.parse(await searchParams);
  const allowed = hasPermission(actor, "taxonomy:manage");
  const [rows, empty] = await Promise.all([taxonomyWorkspace(actor, tab, q, sort), allowed && tab !== "series" ? isTaxonomyEmpty() : false]);
  return <Workspace actor={actor} title="Taksonomi">
    <TaxonomyPanel key={JSON.stringify([tab, q, sort])} kind={tab} q={q} sort={sort} allowed={allowed} canRestorePreset={empty}
      rows={rows} />
  </Workspace>;
}
