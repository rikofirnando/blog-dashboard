import { opaqueToken } from "@/lib/auth-input";
import { factorCode } from "@/lib/modern-auth";
import { z } from "zod";
import { api, details, input, json, sessionToken, validateOrigin } from "@/server/auth/http";
import { completeTotp } from "@/server/services/authentication";

export const POST = api(async (request) => {
  validateOrigin(request);
  const { challenge, code } = await input(request, z.strictObject({ challenge: opaqueToken, code: factorCode }));
  const { token, recoveryCodes } = await completeTotp(challenge, code, sessionToken(request), details(request));
  return json({ ok: true, recoveryCodes }, 200, token);
});
