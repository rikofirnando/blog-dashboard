import Link from "next/link";
import { opaqueToken } from "@/lib/auth-input";
import { readAuthPolicy } from "@/server/services/auth-policy";
import { RegisterForm } from "./register-form";

import { otpDeliverySettings } from "@/server/services/otp-settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ invite?: string }> }) {
  const [params, { policy }, delivery] = await Promise.all([searchParams, readAuthPolicy(), otpDeliverySettings()]);
  const invite = opaqueToken.safeParse(params.invite).data;
  return <>
    <header>
      <Link href="/" className="text-sm font-semibold text-accent">Blog Learn With Riko</Link>
      <h1 className="mt-2 font-display text-3xl font-bold sm:text-4xl">Daftar sebagai Penulis</h1>
      <p className="mt-2 text-muted">Ceritakan kontribusi yang ingin Anda buat. Super Admin akan meninjau permintaan Anda.</p>
    </header>
    {policy.open || invite ? <RegisterForm invite={invite} telegram={delivery.configured.telegram} /> :
      <p className="rounded-card border border-rule bg-card p-5">Pendaftaran publik sedang ditutup.</p>}
    <p className="text-sm">Sudah punya akun? <Link className="font-semibold text-accent underline" href="/login">Masuk</Link></p>
  </>;
}
