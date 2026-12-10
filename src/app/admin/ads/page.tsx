import { notFound } from "next/navigation";
import { inboxQuery } from "@/lib/public-submissions";
import { inboxEntries } from "@/server/services/public-submissions";
import { adsWorkspace } from "@/server/services/ads";
import { hasManagementPermission, hasPermission } from "@/server/auth/session";
import { adminActor, Workspace } from "../workspace";
import { AdsPanel } from "./panel";

export default async function Page({ searchParams }: { searchParams: Promise<{ focus?: string; page?: string; tab?: string }> }) {
  const actor = await adminActor();
  if (!hasManagementPermission(actor, "ads:manage")) notFound();
  const params = await searchParams;
  const { focus, page } = inboxQuery.catch({ page: 1 }).parse(params);
  const requestsTab = Boolean(focus || params.tab === "requests");
  const [workspace, requests] = await Promise.all([adsWorkspace(), inboxEntries("ad_request", page, focus)]);
  return <Workspace actor={actor} title="Iklan">
    <AdsPanel key={focus ?? String(requestsTab)} {...workspace} requests={requests} requestsTab={requestsTab} requestPage={page} focus={focus} canUpload={hasPermission(actor, "media:upload")} />
  </Workspace>;
}
