import { after } from "next/server";
import { otpInput } from "@/lib/modern-auth";
import { otpStatusInput } from "@/lib/otp-input";
import { recentOtpDeliveryIssue } from "@/server/services/otp";
import { api, details, input, json, query, sessionToken, validateOrigin } from "@/server/auth/http";
import { otpLogin } from "@/server/services/login-methods";

export const runtime = "nodejs";

export const POST = api(async (request) => {
  validateOrigin(request);
  const result = await otpLogin(await input(request, otpInput), sessionToken(request), details(request));
  if (result.stage === "sent") {
    if (result.deliver) after(result.deliver);
    return json({ stage: result.stage, retryAfterSeconds: result.retryAfterSeconds });
  }
  return result.stage === "complete" ? json({ stage: "complete" }, 200, result.token) : json(result);
});

export const GET = api(async (request) => {
  const { channel } = query(request, otpStatusInput);
  return json(await recentOtpDeliveryIssue(channel));
});
