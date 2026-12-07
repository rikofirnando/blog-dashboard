import { taxonomyInput, taxonomyListInput, type TaxonomyKind } from "../../lib/article-input";
import { userId } from "../../lib/auth-input";
import { createTaxonomy, deleteTaxonomy, getTaxonomy, listTaxonomy, updateTaxonomy } from "../services/taxonomy";
import { api, details, input, json, parseId, query, sessionToken, validateOrigin } from "./http";
import { requirePermission, requireSession } from "./session";

type Context = { params: Promise<{ id: string }> };

export function taxonomyCollection(kind: TaxonomyKind) {
  return {
    GET: api(async (request) => {
      await requireSession(sessionToken(request));
      const { q, limit } = query(request, taxonomyListInput);
      return json(await listTaxonomy(kind, q, limit));
    }),
    POST: api(async (request) => {
      const token = sessionToken(request);
      await requirePermission("taxonomy:manage", token);
      validateOrigin(request);
      return json(await createTaxonomy(token, kind, await input(request, taxonomyInput[kind]), details(request)), 201);
    }),
  };
}

export function taxonomyItem(kind: TaxonomyKind) {
  return {
    GET: api<Context>(async (request, { params }) => {
      await requireSession(sessionToken(request));
      return json(await getTaxonomy(kind, parseId((await params).id, userId)));
    }),
    PATCH: api<Context>(async (request, { params }) => {
      const token = sessionToken(request);
      await requirePermission("taxonomy:manage", token);
      validateOrigin(request);
      const id = parseId((await params).id, userId);
      return json(await updateTaxonomy(token, kind, id, await input(request, taxonomyInput[kind].partial()), details(request)));
    }),
    DELETE: api<Context>(async (request, { params }) => {
      const token = sessionToken(request);
      await requirePermission("taxonomy:manage", token);
      validateOrigin(request);
      await deleteTaxonomy(token, kind, parseId((await params).id, userId), details(request));
      return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
    }),
  };
}
