import { adInput } from "@/lib/ads-input";
import { api, details, input, json, sessionToken, validateOrigin } from "@/server/auth/http";
import { requirePermission } from "@/server/auth/session";
import { manageAds } from "@/server/services/ads";

export const PATCH = api(async (request) => {
  const token = sessionToken(request);
  await requirePermission("settings:manage", token);
  validateOrigin(request);
  return json(await manageAds(token, await input(request, adInput), details(request)));
});
