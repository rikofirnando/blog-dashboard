import { credentials } from "@/lib/auth-input";
import { api, details, input, json, sessionToken, validateOrigin } from "@/server/auth/http";
import { login } from "@/server/services/authentication";

export const POST = api(async (request) => {
  validateOrigin(request);
  const { email, password } = await input(request, credentials);
  const result = await login(email, password, sessionToken(request), details(request));
  if (result.stage === "complete") return json({ stage: result.stage }, 200, result.token);
  return json(result);
});
