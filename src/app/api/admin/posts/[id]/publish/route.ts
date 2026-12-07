import { publishInput } from "@/lib/article-input";
import { userId } from "@/lib/auth-input";
import { api, details, input, json, parseId, sessionToken, validateOrigin } from "@/server/auth/http";
import { requirePermission } from "@/server/auth/session";
import { transitionPost } from "@/server/services/posts";

export const POST = api<{ params: Promise<{ id: string }> }>(async (request, { params }) => {
  const token = sessionToken(request);
  await requirePermission("post:publish", token);
  validateOrigin(request);
  const id = parseId((await params).id, userId);
  const data = await input(request, publishInput);
  return json(await transitionPost(token, id, data.version, "publish", details(request), data.publishedAt ? new Date(data.publishedAt) : undefined));
});
