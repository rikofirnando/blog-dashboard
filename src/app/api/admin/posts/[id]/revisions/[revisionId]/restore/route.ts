import { versionInput } from "@/lib/article-input";
import { userId } from "@/lib/auth-input";
import { api, details, input, json, parseId, sessionToken, validateOrigin } from "@/server/auth/http";
import { requireSession } from "@/server/auth/session";
import { restoreRevision } from "@/server/services/posts";

export const POST = api<{ params: Promise<{ id: string; revisionId: string }> }>(async (request, { params }) => {
  const token = sessionToken(request);
  await requireSession(token);
  validateOrigin(request);
  const ids = await params;
  const data = await input(request, versionInput);
  return json(await restoreRevision(token, parseId(ids.id, userId), parseId(ids.revisionId, userId), data.version, details(request)));
});
