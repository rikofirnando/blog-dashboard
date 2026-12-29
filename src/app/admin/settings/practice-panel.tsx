"use client";

import { RotateCcw, X } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/dialog";
import { managePracticeSettings } from "./actions";
import { settingsButton } from "./styles";

const testId = "settings-practice-global-reset";

export function GlobalPracticeReset() {
  const form = useRef<HTMLFormElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  return <form action={managePracticeSettings} ref={form}>
    <input type="hidden" name="intent" value="reset" />
    <Button ref={trigger} className="min-h-10 whitespace-normal rounded-lg text-left text-sm" variant="destructive"
      data-testid={testId + "-button"} onClick={() => setOpen(true)}>
      <RotateCcw size={16} className="shrink-0" aria-hidden="true" />Reset global data latihan
    </Button>
    <Modal title="Reset global data latihan?" open={open} onOpenChange={setOpen} closeLabel="Tutup"
      description="Data latihan semua peserta akan direset: produk buatan, keranjang, pesanan, dan stok. Akun peserta tetap bisa masuk."
      returnFocus={() => trigger.current?.focus()} testId={testId + "-dialog"}>
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="outline" className={settingsButton} data-testid={testId + "-cancel-button"} onClick={() => setOpen(false)}>
          <X size={16} aria-hidden="true" />Batal
        </Button>
        <Button variant="destructive" className={settingsButton} data-testid={testId + "-confirm-button"} onClick={() => {
          setOpen(false);
          form.current?.requestSubmit();
        }}><RotateCcw size={16} aria-hidden="true" />Reset semua workspace</Button>
      </div>
    </Modal>
  </form>;
}
