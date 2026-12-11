import { modernPasswordInput } from "@/lib/modern-auth";
import { api, details, input, json, sessionToken, validateOrigin } from "@/server/auth/http";
import { login } from "@/server/services/authentication";
import { readAuthPolicy, verifyAuthChallenge } from "@/server/services/auth-policy";

export const runtime = "nodejs";

export const POST = api(async (request) => {
  validateOrigin(request);
  const { email, password, captcha } = await input(request, modernPasswordInput);
  const context = details(request);
  const config = await readAuthPolicy();
  await verifyAuthChallenge(captcha, context, config);
  const result = await login(email, password, sessionToken(request), context);
  if (result.stage === "complete") return json({ stage: result.stage }, 200, result.token);
  return json(result);
});
