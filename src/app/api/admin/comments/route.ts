import { moderationInput, moderationQuery } from "@/lib/public-input";
import { api, details, input, json, query, sessionToken, validateOrigin } from "@/server/auth/http";
import { requirePermission } from "@/server/auth/session";
import { commentSettings, moderate, moderationList } from "@/server/services/comments";

export const GET = api(async (request) => {
  await requirePermission("comment:moderate", sessionToken(request));
  const [comments, settings] = await Promise.all([moderationList(query(request, moderationQuery)), commentSettings()]);
  return json({ data: comments.rows, hasNext: comments.hasNext, settings });
});
export const PATCH = api(async (request) => {
  const token = sessionToken(request);
  await requirePermission("comment:moderate", token);
  validateOrigin(request);
  await moderate(token, await input(request, moderationInput), details(request));
  return json({ updated: true });
});
