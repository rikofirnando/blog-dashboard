import { adPublicInput, adTrackingInput } from "@/lib/ads-input";
import { api, details, input, json, query, validateOrigin } from "@/server/auth/http";
import { publicAds, trackAd } from "@/server/services/ads";

export const GET = api(async (request) => json(await publicAds(query(request, adPublicInput))));
export const POST = api(async (request) => {
  validateOrigin(request);
  const exhausted = await trackAd(await input(request, adTrackingInput), details(request));
  return new Response(null, { status: 204, headers: { "X-Ad-Unavailable": exhausted ? "1" : "0" } });
});
