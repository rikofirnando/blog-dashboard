import Link from "next/link";
import { LoginForm } from "../../admin/login/login-form";
import { readAuthPolicy } from "@/server/services/auth-policy";

import { otpDeliverySettings } from "@/server/services/otp-settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const [{ policy }, delivery] = await Promise.all([readAuthPolicy(), otpDeliverySettings()]);
  return <>
    <header>
      <Link href="/" className="text-sm font-semibold text-accent">Blog Learn With Riko</Link>
      <h1 className="mt-2 font-display text-3xl font-bold sm:text-4xl">Masuk ke Blog Dashboard</h1>
    </header>
    <LoginForm preferEmail={delivery.configured.email || delivery.sandbox} options={{ emailOtp: policy.emailOtp, phoneOtp: policy.phoneOtp, telegramOtp: delivery.configured.telegram, authenticator: policy.authenticator, password: policy.password }} />
    {policy.open && <p className="text-sm">Ingin berkontribusi? <Link className="font-semibold text-accent underline" href="/register">Daftar akun</Link></p>}
  </>;
}
