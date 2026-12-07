import { socialScheduleInput } from "@/lib/scheduler-input";
import { api, details, input, json, sessionToken, validateOrigin } from "@/server/auth/http";
import { requirePermission } from "@/server/auth/session";
import { scheduleSocial } from "@/server/services/scheduler";

export const POST = api(async (request) => {
  const token = sessionToken(request);
  await requirePermission("post:publish", token);
  validateOrigin(request);
  return json(await scheduleSocial(token, await input(request, socialScheduleInput), details(request)), 202);
});
