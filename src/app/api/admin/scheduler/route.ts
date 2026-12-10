import { schedulerInput } from "@/lib/scheduler-input";
import { api, details, input, json, sessionToken, validateOrigin } from "@/server/auth/http";
import { requireManagementPermission } from "@/server/auth/session";
import { manageScheduler } from "@/server/services/scheduler";

export const POST = api(async (request) => {
  const token = sessionToken(request);
  await requireManagementPermission("scheduler:manage", token);
  validateOrigin(request);
  return json(await manageScheduler(token, await input(request, schedulerInput), details(request)));
});
