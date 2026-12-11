"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/surface";
import { demoCredentials, disposableDomains } from "@/lib/practice/schemas";
import { ErrorText, mutate, useLab, useLabAction } from "./client";
import { link } from "./common";
import { TextField } from "./forms";

export function PracticeAccount({ register, registered }: { register: boolean; registered?: boolean }) {
  const { t, href } = useLab();
  const router = useRouter();
  const { pending, error, run } = useLabAction();
  const prefix = register ? "register" : "login";
  async function login(input: { email: FormDataEntryValue | null; password: FormDataEntryValue | null }) {
    if (await run(() => mutate("/auth/login", "POST", input))) router.push(href("/shop"));
  }
  return <Card className="mx-auto max-w-xl space-y-5">
    <div className="space-y-2">
      <h1 className="font-display text-3xl font-bold">{register ? t("Daftar akun latihan", "Register a practice account") : t("Masuk ke lab", "Sign in to practice")}</h1>
      <p className="text-muted">{t("Gunakan data fiktif untuk workspace latihan Anda.", "Use fictitious data for your practice workspace.")}</p>
    </div>
    {registered && !register && <p role="status" data-testid="login-registration-success-message" className="rounded-md border border-accent bg-paper p-3">
      {t("Pendaftaran berhasil. Masuk untuk membuka workspace Anda.", "Registration succeeded. Sign in to open your workspace.")}
    </p>}
    <form className="space-y-4" noValidate onSubmit={async (event) => {
      event.preventDefault();
      const fields = new FormData(event.currentTarget);
      const input = { email: fields.get("email"), password: fields.get("password") };
      if (!register) return login(input);
      const result = await run(() => mutate("/auth/register", "POST", {
        ...input, name: fields.get("name"), confirmPassword: fields.get("confirmPassword"), acceptTerms: fields.has("acceptTerms"),
      }), false);
      if (result) router.push(href("/login", { registered: "1" }));
    }}>
      {register && <TextField testId="register-name-input" name="name" error={error} label={t("Nama Lengkap", "Full name")}
        autoComplete="off" help={t("3–50 karakter.", "3–50 characters.")} required />}
      <TextField testId={prefix + "-email-input"} name="email" error={error} type="email" required spellCheck={false}
        autoComplete="off" label={t("Alamat Email", "Email address")}
        help={register ? t("Gunakan format email yang valid. Domain email sementara dan subdomainnya ditolak.", "Use a valid email address. Disposable domains and their subdomains are blocked.") : undefined} />
      {register && <details className="text-sm text-muted">
        <summary className="cursor-pointer font-medium" data-testid="register-disposable-domains-toggle">{t("Lihat domain email yang ditolak", "View blocked email domains")}</summary>
        <p className="mt-2 break-words font-mono text-xs" translate="no">{disposableDomains.join(", ")}</p>
      </details>}
      <TextField testId={prefix + "-password-input"} name="password" error={error} type="password" required autoComplete="new-password"
        label={t("Kata Sandi", "Password")}
        help={register ? t("8–64 karakter, dengan huruf besar, huruf kecil, dan angka.", "8–64 characters, with uppercase, lowercase, and a number.") : undefined} />
      {register && <>
        <TextField testId="register-confirm-password-input" name="confirmPassword" error={error} type="password" required
          autoComplete="new-password" label={t("Konfirmasi Kata Sandi", "Confirm password")} help={t("Harus sama dengan kata sandi.", "Must match the password.")} />
        <label className="flex min-h-10 items-center gap-2 text-sm font-medium">
          <input id="register-terms-checkbox" name="acceptTerms" type="checkbox" required data-testid="register-terms-checkbox"
            aria-describedby="register-terms-help register-terms-validation-message" />
          {t("Saya menyetujui Syarat & Ketentuan latihan.", "I accept the practice terms and conditions.")}
        </label>
        <p id="register-terms-help" className="text-xs text-muted">
          {t("Gunakan data fiktif untuk belajar. Data workspace dapat direset oleh Super Admin.", "Use fictitious data for learning. A Super Admin can reset workspace data.")}
        </p>
        <ErrorText error={error} field="acceptTerms" testId="register-terms-validation-message" />
      </>}
      <ErrorText error={error} testId={prefix + "-form-alert"} />
      <Button type="submit" disabled={pending} data-testid={prefix + "-submit-button"}>{register ? t("Daftar", "Register") : t("Masuk", "Sign in")}</Button>
    </form>
    {!register && <Button variant="outline" onClick={() => void login(demoCredentials)} disabled={pending} data-testid="login-demo-account-button">
      {t("Gunakan akun latihan demo", "Use the demo practice account")}
    </Button>}
    {!register && <p className="break-all text-sm text-muted" translate="no">{demoCredentials.email} · {demoCredentials.password}</p>}
    <p className="text-sm"><Link className={link} href={href(register ? "/login" : "/register")} data-testid={prefix + "-switch-link"}>
      {register ? t("Sudah punya akun? Masuk", "Have an account? Sign in") : t("Buat akun latihan", "Create a practice account")}
    </Link></p>
  </Card>;
}
