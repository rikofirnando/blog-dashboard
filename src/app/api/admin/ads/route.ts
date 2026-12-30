import { adDailyStatsQuery, adInput } from "@/lib/ads-input";
import { api, details, input, json, query, sessionToken, validateOrigin } from "@/server/auth/http";
import { requireManagementPermission } from "@/server/auth/session";
import { manageAds, summarizeDailyAds } from "@/server/services/ads";

export const runtime = "nodejs";

export const GET = api(async (request) =>
  json(await summarizeDailyAds(sessionToken(request), query(request, adDailyStatsQuery))));

export const PATCH = api(async (request) => {
  const token = sessionToken(request);
  await requireManagementPermission("ads:manage", token);
  validateOrigin(request);
  return json(await manageAds(token, await input(request, adInput), details(request)));
});
