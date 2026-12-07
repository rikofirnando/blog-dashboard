import { redeemToken } from "@/lib/auth-input";
import { api, details, input, json, validateOrigin } from "@/server/auth/http";
import { redeemLink } from "@/server/services/authentication";

export const POST = api(async (request) => {
  validateOrigin(request);
  const { token, password } = await input(request, redeemToken);
  await redeemLink(token, password, "reset_password", details(request));
  return json({ ok: true }, 200, "");
});
