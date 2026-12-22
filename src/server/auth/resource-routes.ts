import "server-only";
import { resourceInputs, type Kind, markdownInput } from "@/lib/resources";
import { userId } from "@/lib/auth-input";
import { changeResource, listResources, resourceById, renderResource } from "../services/resources";
import { api, details, input, json, parseId, sessionToken, validateOrigin } from "./http";
import { requirePermission } from "./session";

type Context = { params: Promise<{ id: string }> };
async function authorize(request: Request) {
  const token = sessionToken(request);
  await requirePermission("taxonomy:manage", token);
  if (request.method !== "GET") validateOrigin(request);
  return token;
}
export const previewResource = api(async (request) => {
  await authorize(request);
  const { source } = await input(request, markdownInput, 131072);
  return json({ html: await renderResource(source) });
});
export function resourceRoutes(kind: Kind) {
  const schema = resourceInputs[kind];
  return {
    published: api(async () => json(await listResources(kind, true))),
    list: api(async (request) => {
      await authorize(request);
      return json(await listResources(kind, false));
    }),
    create: api(async (request) => {
      const token = await authorize(request);
      return json(await changeResource(kind, token, details(request), undefined, await input(request, schema, 262144)), 201);
    }),
    read: api<Context>(async (request, { params }) => {
      await authorize(request);
      return json(await resourceById(kind, parseId((await params).id, userId)));
    }),
    update: api<Context>(async (request, { params }) => {
      const token = await authorize(request);
      const body = await input(request, schema.partial(), 262144);
      return json(await changeResource(kind, token, details(request), parseId((await params).id, userId), body));
    }),
    remove: api<Context>(async (request, { params }) => {
      const token = await authorize(request);
      await changeResource(kind, token, details(request), parseId((await params).id, userId));
      return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
    }),
  };
}
