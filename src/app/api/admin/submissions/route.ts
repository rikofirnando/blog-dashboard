import { inboxInput } from "@/lib/public-submissions";
import { api, details, input, json, sessionToken, validateOrigin } from "@/server/auth/http";
import { manageSubmission } from "@/server/services/public-submissions";

export const PATCH = api(async (request) => {
  validateOrigin(request);
  return json(await manageSubmission(sessionToken(request), await input(request, inboxInput), details(request)));
});
