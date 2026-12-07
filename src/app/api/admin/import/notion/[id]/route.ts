import { notionId } from "@/lib/notion-input";
import { api, json, parseId, sessionToken } from "@/server/auth/http";
import { requirePermission } from "@/server/auth/session";
import { notionJob } from "@/server/services/notion-import";

export const GET = api<{ params: Promise<{ id: string }> }>(async (request, { params }) => {
  const actor = await requirePermission("notion:import", sessionToken(request));
  return json(await notionJob(actor, parseId((await params).id, notionId)));
});
