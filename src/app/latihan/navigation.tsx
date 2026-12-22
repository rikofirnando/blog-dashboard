"use client";

import Link from "next/link";
import { useEffect } from "react";
import { progress } from "./progress";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { ErrorText, mutate, useLab, useLabAction } from "./client";

export function LabNavigation({ section }: { section: string }) {
  const { href, t, profile, ready, count } = useLab();
  const router = useRouter();
  useEffect(() => {
    if (["shop", "orders", "cart"].includes(section) && (progress() & 4)) progress(8);
  }, [section]);
  const { run, pending, error } = useLabAction();
  return <div className="border-b border-rule pb-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <nav aria-label={t("Navigasi lab", "Practice navigation")} className="practice-dock [&>a]:!px-2 xl:[&>a]:!px-3 flex min-w-0 max-w-full overflow-x-auto motion-safe:scroll-smooth [&>a]:shrink-0 items-center gap-1">
        {[["hub", "", "Hub"], ["shop", "/shop", "Shop"], ["orders", "/orders", "Orders"], ["api", "/api", "API"], ["performance", "/performance", "Performance"], ["form-mahasiswa", "/form-mahasiswa", "Form"], ["qa-manual", "/qa-manual", "QA Manual"]].map(([key, url, label]) =>
          <Button key={key} asChild variant={section === key ? "default" : "ghost"}><Link href={href(url)}
            aria-current={section === key ? "location" : undefined} data-testid={`practice-nav-${key}-link`}>{label}</Link></Button>)}
      </nav>
      <div className="flex flex-wrap items-center gap-2">
        <Button asChild variant="outline"><Link href={href("/cart")} data-testid="practice-nav-cart-link" aria-current={section === "cart" ? "page" : undefined}>
          <Icon name="archive" small />{t("Keranjang", "Cart")}
          <span className="rounded-full bg-paper px-2 tabular-nums" data-testid="practice-nav-cart-badge">{count}</span>
        </Link></Button>
        {ready && <details className="relative">
          <summary className="public-nav-control cursor-pointer" data-testid="practice-nav-account-menu">
            <Icon name="person" small />{t("Akun lab", "Practice account")}
          </summary>
          <div className="absolute right-0 z-30 mt-2 flex w-56 max-w-[80vw] flex-col gap-2 rounded-md border border-rule bg-card p-3 shadow-lg">
            {profile ? <>
              <p className="break-words text-sm font-semibold" data-testid="practice-nav-account-name">{profile.name}</p>
              <Button variant="outline" disabled={pending} data-testid="practice-nav-logout-button" onClick={async () => {
                if (await run(() => mutate("/auth/logout", "POST"))) router.push(href("/login"));
              }}>{t("Keluar", "Sign out")}</Button>
            </> : <>
              <Button asChild><Link href={href("/login")} data-testid="practice-nav-login-link">{t("Masuk", "Sign in")}</Link></Button>
              <Button asChild variant="outline"><Link href={href("/register")} data-testid="practice-nav-register-link">{t("Daftar", "Register")}</Link></Button>
            </>}
          </div>
        </details>}
      </div>
    </div>
    <ErrorText error={error} testId="practice-nav-logout-alert" />
  </div>;
}
