"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ErrorText, mutate, useLab, useLabAction } from "./client";

export function WorkspaceReset() {
  const { profile, href, t, toast } = useLab();
  const { run, pending, error } = useLabAction();
  return <div className="space-y-2">
    {profile ? <ConfirmDialog testId="hub-workspace-reset" title={t("Reset workspace latihan?", "Reset the practice workspace?")}
      description={t("Produk buatan, keranjang, pesanan, dan stok workspace ini akan kembali ke kondisi awal.",
        "Your workspace products, cart, orders, and stock will return to their starting state.")}
      trigger={t("Reset Data Latihan ke Default", "Reset practice data to defaults")} confirm={t("Reset workspace", "Reset workspace")}
      cancel={t("Batal", "Cancel")} close={t("Tutup", "Close")} pending={pending}
      onConfirm={async () => {
        if (await run(() => mutate("/workspace/reset", "POST"))) toast(t("Workspace latihan direset.", "Practice workspace reset."));
      }} /> : <Button asChild variant="outline"><Link href={href("/login")} data-testid="hub-workspace-signin-link">
        {t("Masuk untuk reset data latihan", "Sign in to reset practice data")}
      </Link></Button>}
    <ErrorText error={error} testId="hub-workspace-reset-alert" />
  </div>;
}
