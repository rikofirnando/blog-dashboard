import { LoginForm } from "../../admin/login/login-form";
import { readAuthPolicy } from "@/server/services/auth-policy";

import { otpDeliverySettings } from "@/server/services/otp-settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const [{ policy }, delivery] = await Promise.all([readAuthPolicy(), otpDeliverySettings()]);
  return <LoginForm registrationOpen={policy.open} options={{
    emailOtp: policy.emailOtp && (delivery.configured.email || delivery.sandbox),
    phoneOtp: policy.phoneOtp && (delivery.configured.whatsapp || delivery.sandbox),
    telegramOtp: delivery.configured.telegram,
    authenticator: policy.authenticator,
    password: policy.password,
  }} />;
}
