import { userId } from "@/lib/auth-input";
import { revisionListInput } from "@/lib/article-input";
import { api, json, parseId, query, sessionToken } from "@/server/auth/http";
import { requireSession } from "@/server/auth/session";
import { revisions } from "@/server/services/posts";

export const GET = api<{ params: Promise<{ id: string }> }>(async (request, { params }) => {
  const actor = await requireSession(sessionToken(request));
  return json(await revisions(actor, parseId((await params).id, userId), query(request, revisionListInput).before));
});
