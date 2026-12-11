"use client";

import { useRef } from "react";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { managePracticeSettings } from "./actions";

export function GlobalPracticeReset() {
  const form = useRef<HTMLFormElement>(null);
  return <form action={managePracticeSettings} ref={form}>
    <input type="hidden" name="intent" value="reset" />
    <ConfirmDialog testId="settings-practice-global-reset" title="Reset global data latihan?"
      description="Produk buatan, keranjang, pesanan, dan stok seluruh workspace akan direset. Akun peserta tetap bisa masuk."
      trigger="Reset global data latihan" confirm="Reset semua workspace" onConfirm={() => form.current?.requestSubmit()} />
  </form>;
}
