import { publicationBatchInput } from "@/lib/scheduler-input";
import { api, details, input, json, sessionToken, validateOrigin } from "@/server/auth/http";
import { requirePermission } from "@/server/auth/session";
import { schedulePosts } from "@/server/services/posts";

export const POST = api(async (request) => {
  const token = sessionToken(request);
  await requirePermission("post:publish", token);
  validateOrigin(request);
  return json(await schedulePosts(token, await input(request, publicationBatchInput), details(request)));
});
