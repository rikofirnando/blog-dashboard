import { importHistoryInput } from "@/lib/notion-input";
import { api, details, input, json, sessionToken, validateOrigin } from "@/server/auth/http";
import { requirePermission } from "@/server/auth/session";
import { hideImportHistory } from "@/server/services/notion-import";

export const PATCH = api(async (request) => {
  const token = sessionToken(request);
  await requirePermission("notion:import", token);
  validateOrigin(request);
  const selection = await input(request, importHistoryInput);
  await hideImportHistory(token, selection, details(request));
  return json({ ok: true });
});
