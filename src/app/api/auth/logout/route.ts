import { api, details, json, sessionToken, validateOrigin } from "@/server/auth/http";
import { logout } from "@/server/services/authentication";

export const POST = api(async (request) => {
  validateOrigin(request);
  await logout(sessionToken(request), details(request));
  return json({ ok: true }, 200, "");
});
