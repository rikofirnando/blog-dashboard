import { deletePostInput, updatePostInput } from "@/lib/article-input";
import { userId } from "@/lib/auth-input";
import { api, details, input, json, parseId, query, sessionToken, validateOrigin } from "@/server/auth/http";
import { requirePermission, requireSession } from "@/server/auth/session";
import { getPost, trashPost, updatePost } from "@/server/services/posts";

type Context = { params: Promise<{ id: string }> };

export const GET = api<Context>(async (request, { params }) => {
  const actor = await requireSession(sessionToken(request));
  return json(await getPost(actor, parseId((await params).id, userId)));
});

export const DELETE = api<Context>(async (request, { params }) => {
  const token = sessionToken(request);
  await requirePermission("post:delete", token);
  validateOrigin(request);
  const id = parseId((await params).id, userId);
  const { permanent } = query(request, deletePostInput);
  await trashPost(token, id, permanent === "true", details(request));
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
});

export const PATCH = api<Context>(async (request, { params }) => {
  const token = sessionToken(request);
  await requireSession(token);
  validateOrigin(request);
  const id = parseId((await params).id, userId);
  return json(await updatePost(token, id, await input(request, updatePostInput, 1_048_576), details(request)));
});
