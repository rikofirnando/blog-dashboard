"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { Info, LoaderCircle, Trash2, TriangleAlert, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { useDashboardEnglish } from "../language";

type Confirmation = {
  title: string;
  description: string;
  variant?: "warning" | "discard" | "danger" | "info" | "primary";
  confirmLabel?: string;
  cancelLabel?: string;
  icon?: ReactNode;
  actionIcon?: ReactNode;
  testId: string;
};

export function ConfirmDialog({
  title, description, variant = "primary", confirmLabel, cancelLabel, icon, actionIcon, testId,
  open, onDecision, onCloseAutoFocus, isLoading,
}: Confirmation & {
  open: boolean;
  onDecision: (confirmed: boolean) => void;
  onCloseAutoFocus: (event: Event) => void;
  isLoading?: boolean;
}) {
  const en = useDashboardEnglish();
  const safeButton = useRef<HTMLButtonElement>(null);
  const warning = variant === "warning" || variant === "discard";
  const destructive = warning || variant === "danger";
  const BadgeIcon = warning ? TriangleAlert : destructive ? Trash2 : Info;
  const badge = warning ? "bg-ui-warning-bg text-ui-warning"
    : destructive ? "bg-ui-danger-bg text-ui-danger"
    : "bg-ui-info-bg text-ui-link";

  return <Dialog.Root open={open} onOpenChange={next => { if (!next && !isLoading) onDecision(false); }}>
    <Dialog.Portal>
      <Dialog.Overlay className="dashboard-confirm-overlay fixed inset-0 z-[120] bg-slate-950/50 backdrop-blur-[2px]" />
      <Dialog.Content role="alertdialog" aria-modal="true" aria-busy={isLoading} data-testid={testId}
        className="dashboard-confirm-card fixed inset-0 z-[120] m-auto h-fit max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-[420px] overflow-y-auto overscroll-contain rounded-2xl border border-rule bg-card p-6 text-ink shadow-2xl font-ui"
        onOpenAutoFocus={event => {
          event.preventDefault();
          safeButton.current?.focus();
        }}
        onCloseAutoFocus={onCloseAutoFocus}
        onEscapeKeyDown={event => {
          event.preventDefault();
          event.stopPropagation();
          if (!isLoading) onDecision(false);
        }}
        onPointerDownOutside={event => {
          if (isLoading || event.detail.originalEvent.button !== 0) event.preventDefault();
        }}>
        <div className={`mb-3 flex size-10 shrink-0 items-center justify-center rounded-full ${badge}`} aria-hidden>
          {icon ?? <BadgeIcon size={20} />}
        </div>
        <Dialog.Close asChild>
          <Button variant="ghost" className="absolute right-3 top-3 size-8 min-h-0 rounded-lg p-0"
            disabled={!open || isLoading} aria-label={en ? "Close dialog" : "Tutup dialog"}
            data-testid={testId + "-close-button"}><X size={16} aria-hidden /></Button>
        </Dialog.Close>
        <Dialog.Title className="text-base font-semibold leading-snug">{title}</Dialog.Title>
        <Dialog.Description className="mt-1.5 text-sm leading-relaxed text-muted [overflow-wrap:anywhere]">{description}</Dialog.Description>
        <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
          <Button ref={safeButton} variant="outline" className="whitespace-nowrap rounded-lg bg-paper px-4 hover:bg-[var(--color-hover)]"
            data-testid={testId + "-cancel-button"} disabled={!open || isLoading}
            onClick={() => onDecision(false)}>{cancelLabel ?? (en ? "Cancel" : "Batal")}</Button>
          <Button className={`whitespace-nowrap rounded-lg px-4 font-medium ${destructive ? "bg-rose-700 text-white hover:bg-rose-800" : ""}`}
            data-testid={testId + "-confirm-button"} disabled={!open || isLoading}
            onClick={() => onDecision(true)}>
            {isLoading ? <LoaderCircle size={16} aria-hidden className="motion-safe:animate-spin" />
              : actionIcon ?? (destructive && <Trash2 size={16} aria-hidden />)}
            {confirmLabel ?? (en ? "Confirm" : "Konfirmasi")}
          </Button>
        </div>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}

type Pending = {
  resolve: (confirmed: boolean) => void;
  trigger: HTMLElement | null;
  decision?: boolean;
};

export function useConfirm() {
  const [options, setOptions] = useState<Confirmation>();
  const [open, setOpen] = useState(false);
  const pending = useRef<Pending | null>(null);

  useEffect(() => () => {
    pending.current?.resolve(false);
    pending.current = null;
  }, []);

  const ask = useCallback((options: Confirmation, trigger = document.activeElement): Promise<boolean> => {
    if (pending.current) return Promise.resolve(false);
    return new Promise(resolve => {
      pending.current = { resolve, trigger: trigger instanceof HTMLElement ? trigger : null };
      setOptions(options);
      setOpen(true);
    });
  }, []);

  function choose(confirmed: boolean) {
    if (!pending.current || pending.current.decision !== undefined) return;
    pending.current.decision = confirmed;
    setOpen(false);
  }

  function finish(event: Event) {
    event.preventDefault();
    const current = pending.current;
    if (!current) return;
    pending.current = null;
    current.trigger?.focus({ preventScroll: true });
    current.resolve(current.decision ?? false);
    setOptions(undefined);
  }

  const dialog = options && <ConfirmDialog {...options} open={open} onDecision={choose} onCloseAutoFocus={finish} />;
  return { ask, dialog };
}
