import { otpSettingsInput, otpTestInput } from "@/lib/otp-input";
import { api, details, input, json, sessionToken, validateOrigin } from "@/server/auth/http";
import { testOtpDelivery } from "@/server/services/otp-delivery";
import { saveOtpSettings } from "@/server/services/otp-settings";

export const runtime = "nodejs";

export const PATCH = api(async (request) => {
  validateOrigin(request);
  await saveOtpSettings(sessionToken(request), await input(request, otpSettingsInput), details(request));
  return json({ ok: true });
});

export const POST = api(async (request) => {
  validateOrigin(request);
  return json(await testOtpDelivery(sessionToken(request), await input(request, otpTestInput)));
});
