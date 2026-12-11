import { authenticatorInput } from "@/lib/modern-auth";
import { api, details, input, json, sessionToken, validateOrigin } from "@/server/auth/http";
import { directAuthenticator } from "@/server/services/login-methods";

export const POST = api(async (request) => {
  validateOrigin(request);
  const data = await input(request, authenticatorInput);
  return json({ stage: "complete" }, 200, await directAuthenticator(data, sessionToken(request), details(request)));
});
