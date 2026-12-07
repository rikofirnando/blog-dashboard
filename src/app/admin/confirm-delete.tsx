"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";

type Confirmation = { description: string; onConfirm: () => void; all?: boolean };

export function useConfirmDelete() {
  const [action, setAction] = useState<Confirmation>();
  const [step, setStep] = useState(1);
  const trigger = useRef<HTMLElement | null>(null);

  function confirmDelete(confirmation: Confirmation) {
    trigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setStep(1);
    setAction(confirmation);
  }

  return { confirmDelete, confirmation: <Dialog.Root open={!!action} onOpenChange={(open) => {
    if (!open) setAction(undefined);
  }}>
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-[70] bg-slate-950/60 backdrop-blur-[4px] motion-safe:animate-[confirm-delete-fade-in_160ms_ease-out]" />
      <Dialog.Content onCloseAutoFocus={(event) => {
        event.preventDefault();
        trigger.current?.focus();
      }} className="fixed inset-0 z-[71] m-auto h-fit w-[calc(100%-2rem)] max-w-md rounded-card border border-rule bg-card p-6 text-ink shadow-xl motion-safe:animate-[confirm-delete-fade-in_160ms_ease-out]">
        <div className="mb-4 grid size-11 place-items-center rounded-full bg-[color-mix(in_srgb,var(--color-danger)_12%,transparent)] text-[var(--color-danger)]">
          <Icon name="trash" />
        </div>
        {action?.all && <p className="mb-2 w-fit rounded-full border border-rule bg-paper px-2.5 py-1 text-xs font-semibold text-muted">
          Konfirmasi Tahap {step} dari 2
        </p>}
        <Dialog.Title className="font-display text-xl font-bold">{action?.all ? "Hapus semua item?" : "Konfirmasi penghapusan"}</Dialog.Title>
        <Dialog.Description className="mt-2 text-sm text-muted">{action?.description}
          {step === 2 && " Pilih Ya, Hapus untuk melanjutkan."}
        </Dialog.Description>
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <Dialog.Close asChild><Button variant="outline">Batal</Button></Dialog.Close>
          <Button className="bg-red-700 text-white hover:bg-red-800 dark:bg-red-600 dark:hover:bg-red-700" onClick={(event) => {
            if (action?.all && step === 1) {
              setStep(2);
              (event.currentTarget.previousElementSibling as HTMLElement | null)?.focus();
              return;
            }
            setAction(undefined);
            action?.onConfirm();
          }}><Icon name="trash" />{action?.all && step === 1 ? "Lanjutkan" : "Ya, Hapus"}</Button>
        </div>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root> };
}
