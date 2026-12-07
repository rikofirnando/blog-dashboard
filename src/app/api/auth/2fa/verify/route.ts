import { verifyTotp } from "@/lib/auth-input";
import { api, details, input, json, sessionToken, validateOrigin } from "@/server/auth/http";
import { completeTotp } from "@/server/services/authentication";

export const POST = api(async (request) => {
  validateOrigin(request);
  const { challenge, code } = await input(request, verifyTotp);
  return json({ ok: true }, 200, await completeTotp(challenge, code, sessionToken(request), details(request)));
});
