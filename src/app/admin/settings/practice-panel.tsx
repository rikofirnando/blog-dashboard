"use client";

import { useRef, useState } from "react";
import { RotateCcw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/dialog";
import { Card } from "@/components/ui/surface";
import { useDashboardEnglish } from "../language";
import { managePracticeSettings } from "./actions";
import { control, Copy } from "./settings-controls";

export function GlobalPracticeReset() {
  const english = useDashboardEnglish();
  const [open, setOpen] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const description = english
    ? "This resets practice data for every participant: products, carts, orders, and inventory. Participant accounts can still sign in."
    : "Data latihan semua peserta akan direset: produk buatan, keranjang, pesanan, dan stok. Akun peserta tetap bisa masuk.";

  return <Card className="space-y-4 border-[var(--color-danger)] sm:p-5">
    <h2 className="font-display text-lg font-bold text-[var(--color-danger)]"><Copy en="Danger zone">Zona berbahaya</Copy></h2>
    <p className="text-sm text-muted"><Copy en="Reset practice data across all participant workspaces.">Reset data latihan di semua workspace peserta.</Copy></p>
    <form action={managePracticeSettings} ref={form}>
      <input type="hidden" name="intent" value="reset" />
      <Button ref={trigger} variant="destructive" className={control} data-testid="settings-practice-global-reset-button" onClick={() => setOpen(true)}>
        <RotateCcw aria-hidden size={16} /><Copy en="Reset all practice data">Reset global data latihan</Copy>
      </Button>
      <Modal title={english ? "Reset all practice data?" : "Reset global data latihan?"} description={description}
        open={open} onOpenChange={setOpen} returnFocus={() => trigger.current?.focus()}
        testId="settings-practice-global-reset-dialog" closeLabel={english ? "Close" : "Tutup"}>
        <div className="flex flex-wrap justify-end gap-2">
          <Button className={control} variant="outline" data-testid="settings-practice-global-reset-cancel-button" onClick={() => setOpen(false)}>
            <X aria-hidden size={16} /><Copy en="Cancel">Batal</Copy>
          </Button>
          <Button className={control} variant="destructive" data-testid="settings-practice-global-reset-confirm-button" onClick={() => {
            setOpen(false);
            form.current?.requestSubmit();
          }}><RotateCcw aria-hidden size={16} /><Copy en="Reset all workspaces">Reset semua workspace</Copy></Button>
        </div>
      </Modal>
    </form>
  </Card>;
}
