"use client";

import { useRef, useState } from "react";
import { Button } from "./button";
import { Modal } from "./dialog";

export function ConfirmDialog({ testId, title, description, trigger, confirm, cancel = "Batal", close = "Tutup", pending, disabled, onConfirm }: {
  testId: string; title: string; description: string; trigger: string; confirm: string; cancel?: string; close?: string;
  pending?: boolean; disabled?: boolean; onConfirm: () => void | Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  return <>
    <Button ref={button} variant="outline" disabled={disabled || pending} data-testid={testId + "-button"} onClick={() => setOpen(true)}>{trigger}</Button>
    <Modal title={title} description={description} open={open} onOpenChange={setOpen} dismissible={!pending}
      returnFocus={() => button.current?.focus()} testId={testId + "-dialog"} closeLabel={close}>
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="outline" disabled={pending} data-testid={testId + "-cancel-button"} onClick={() => setOpen(false)}>{cancel}</Button>
        <Button variant="destructive" disabled={pending} data-testid={testId + "-confirm-button"} onClick={() => {
          setOpen(false);
          void onConfirm();
        }}>{confirm}</Button>
      </div>
    </Modal>
  </>;
}
