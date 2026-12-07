import { createPostInput, postListInput } from "@/lib/article-input";
import { api, details, input, json, query, sessionToken, validateOrigin } from "@/server/auth/http";
import { requirePermission, requireSession } from "@/server/auth/session";
import { createPost, listPosts } from "@/server/services/posts";

export const GET = api(async (request) => {
  const actor = await requireSession(sessionToken(request));
  return json(await listPosts(actor, query(request, postListInput)));
});

export const POST = api(async (request) => {
  const token = sessionToken(request);
  await requirePermission("post:create", token);
  validateOrigin(request);
  return json(await createPost(token, await input(request, createPostInput, 1_048_576), details(request)), 201);
});
