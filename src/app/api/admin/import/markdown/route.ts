import { markdownImportInput, markdownLimits } from "@/lib/markdown-input";
import { api, details, input, json, sessionToken, validateOrigin } from "@/server/auth/http";
import { requirePermission } from "@/server/auth/session";
import { importMarkdown } from "@/server/services/markdown-import";

export const POST = api(async (request) => {
  const token = sessionToken(request);
  await requirePermission("notion:import", token);
  validateOrigin(request);
  const data = await input(request, markdownImportInput, markdownLimits.requestBytes);
  return json(await importMarkdown(token, data, details(request)), 201);
});
