import { userId } from "@/lib/auth-input";
import { api, details, json, parseId, sessionToken, validateOrigin } from "@/server/auth/http";
import { requirePermission } from "@/server/auth/session";
import { restorePost } from "@/server/services/posts";

export const POST = api<{ params: Promise<{ id: string }> }>(async (request, { params }) => {
  const token = sessionToken(request);
  await requirePermission("post:delete", token);
  validateOrigin(request);
  return json(await restorePost(token, parseId((await params).id, userId), details(request)));
});
