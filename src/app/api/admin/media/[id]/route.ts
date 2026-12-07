import { userId } from "@/lib/auth-input";
import { mediaDeleteInput, mediaUpdateInput } from "@/lib/media-input";
import { api, details, input, json, parseId, query, sessionToken, validateOrigin } from "@/server/auth/http";
import { requirePermission, requireSession } from "@/server/auth/session";
import { deleteMedia, editMedia, getMedia } from "@/server/services/media";

type Context = { params: Promise<{ id: string }> };

export const GET = api<Context>(async (request, { params }) => {
  const actor = await requireSession(sessionToken(request));
  return json(await getMedia(actor, parseId((await params).id, userId)));
});

export const PATCH = api<Context>(async (request, { params }) => {
  const token = sessionToken(request);
  await requirePermission("media:upload", token);
  validateOrigin(request);
  const id = parseId((await params).id, userId);
  const data = await input(request, mediaUpdateInput);
  return json(await editMedia(token, id, data, details(request)));
});

export const DELETE = api<Context>(async (request, { params }) => {
  const token = sessionToken(request);
  await requirePermission("media:delete", token);
  validateOrigin(request);
  const id = parseId((await params).id, userId);
  const { force } = query(request, mediaDeleteInput);
  await deleteMedia(token, id, force === "true", details(request));
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
});
