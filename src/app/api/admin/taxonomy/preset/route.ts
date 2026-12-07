import { taxonomyPresetInput } from "@/lib/article-input";
import { api, details, input, json, sessionToken, validateOrigin } from "@/server/auth/http";
import { requirePermission } from "@/server/auth/session";
import { loadITTaxonomy } from "@/server/services/taxonomy";

export const POST = api(async (request) => {
  const token = sessionToken(request);
  await requirePermission("taxonomy:manage", token);
  validateOrigin(request);
  await input(request, taxonomyPresetInput);
  return json(await loadITTaxonomy(token, details(request)));
});
