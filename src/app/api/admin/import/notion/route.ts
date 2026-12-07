import { notionJobInput } from "@/lib/notion-input";
import { api, details, input, json, sessionToken, validateOrigin } from "@/server/auth/http";
import { requirePermission } from "@/server/auth/session";
import { listNotionJobs, queueNotion } from "@/server/services/notion-import";

export const GET = api(async (request) => json(await listNotionJobs(await requirePermission("notion:import", sessionToken(request)))));
export const POST = api(async (request) => {
  const token = sessionToken(request);
  await requirePermission("notion:import", token);
  validateOrigin(request);
  return json(await queueNotion(token, await input(request, notionJobInput), details(request)), 202);
});
