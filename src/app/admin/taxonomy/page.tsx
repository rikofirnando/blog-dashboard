import { DashboardLoading } from "../ui/dashboard-loading";
import { Suspense } from "react";
import { CollectionError } from "../ui/feedback";
import { taxonomyWorkspaceQuery } from "@/lib/article-input";
import { hasPermission } from "@/server/auth/session";
import { isTaxonomyEmpty, taxonomyWorkspace } from "@/server/services/taxonomy";
import { adminActor, Workspace } from "../workspace";
import { TabPanel } from "../ui/animated-tabs";
import { TaxonomyPanel, TaxonomyTabs } from "./panel";

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const actor = await adminActor();
  const { tab, q, sort } = taxonomyWorkspaceQuery.parse(await searchParams);
  return <Workspace title="Taksonomi">
    <Suspense fallback={<DashboardLoading bodyOnly page="taxonomy" />}>
      <TaxonomyCollection actor={actor} tab={tab} q={q} sort={sort} />
    </Suspense>
  </Workspace>;
}

async function TaxonomyCollection({ actor, tab, q, sort }: {
  actor: Awaited<ReturnType<typeof adminActor>>;
} & ReturnType<typeof taxonomyWorkspaceQuery.parse>) {
  const allowed = hasPermission(actor, "taxonomy:manage");
  const result = await Promise.all([
    taxonomyWorkspace(actor, tab, q, sort),
    allowed && tab !== "series" ? isTaxonomyEmpty() : false,
  ]).catch(() => null);
  if (!result) return <CollectionError page="taxonomy" message="Daftar taksonomi gagal dimuat." englishMessage="Could not load taxonomy." />;
  const [rows, empty] = result;
  return <>
    <TaxonomyTabs kind={tab} />
    <TabPanel group="taxonomy-kind" value={tab}>
      <TaxonomyPanel key={JSON.stringify([tab, q, sort])} kind={tab} q={q} sort={sort} allowed={allowed}
    canRestorePreset={empty} rows={rows} />
    </TabPanel>
  </>;;
}
