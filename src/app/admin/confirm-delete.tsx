"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Action } from "./ui/controls";
import { useDashboardEnglish } from "./language";
import { Icon } from "@/components/ui/icon";

type Confirmation = { description: string; onConfirm: () => void; all?: boolean; title?: string; label?: string; icon?: ReactNode };
const confirmKeyword = "HAPUS";

export function useConfirmDelete() {
  const [action, setAction] = useState<Confirmation>();
  const en = useDashboardEnglish();
  const [word, setWord] = useState("");
  const trigger = useRef<HTMLElement | null>(null);

  function confirmDelete(confirmation: Confirmation) {
    trigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setWord("");
    setAction(confirmation);
  }

  return { confirmDelete, confirmation: <Dialog.Root open={!!action} onOpenChange={(open) => {
    if (!open) setAction(undefined);
  }}>
    <Dialog.Portal>
      <Dialog.Overlay className="dashboard-overlay motion-safe:animate-[confirm-delete-fade-in_160ms_ease-out]" />
      <Dialog.Content onCloseAutoFocus={(event) => {
        event.preventDefault();
        trigger.current?.focus();
      }} className="ui-dialog motion-safe:animate-[confirm-delete-fade-in_160ms_ease-out]">
        <div className="mb-4 grid size-11 place-items-center rounded-full bg-[color-mix(in_srgb,var(--color-danger)_12%,transparent)] text-[var(--color-danger)]">
          {action?.icon ?? <Icon name="trash" />}
        </div>
        <Dialog.Title className="text-xl font-bold">{action?.title ?? (en ? "Confirm deletion" : "Konfirmasi penghapusan")}</Dialog.Title>
        <Dialog.Description className="mt-2 text-sm text-muted">{action?.description}</Dialog.Description>
        {action?.all && <label className="mt-4 grid gap-1">
          <span>{en ? "Type " : "Ketik "}<strong className="font-bold">{confirmKeyword}</strong>{en ? " to confirm" : " untuk mengonfirmasi"}</span>
          <input className="ui-field" data-testid="admin-delete-confirm-input" autoComplete="off" value={word}
            onChange={event => setWord(event.target.value)} /></label>}
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <Dialog.Close asChild><Button variant="outline">{en ? "Cancel" : "Batal"}</Button></Dialog.Close>
          <Action variant="danger" disabled={action?.all && word !== confirmKeyword} onClick={() => {
            setAction(undefined);
            action?.onConfirm();
          }}>{action?.icon ?? <Icon name="trash" />}{action?.label ?? (en ? "Delete" : "Hapus")}</Action>
        </div>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root> };
}
