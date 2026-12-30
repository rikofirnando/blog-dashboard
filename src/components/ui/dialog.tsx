"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { Button } from "./button";

export function Modal({ title, titleAside, description, open, onOpenChange, children, preview, dismissible = true, wide = false, fitContent = false, drawer = false, compact = false, framed = false, returnFocus, onOpenAutoFocus, onEscapeKeyDown, onKeyDown, testId, closeLabel = "Tutup", closeClassName }:
  { title: string; titleAside?: React.ReactNode; description: string; open: boolean; onOpenChange: (open: boolean) => void; children: React.ReactNode; preview?: React.ReactNode; dismissible?: boolean; wide?: boolean; fitContent?: boolean; drawer?: boolean; compact?: boolean; framed?: boolean; returnFocus?: () => void; onOpenAutoFocus?: (event: Event) => void; onEscapeKeyDown?: (event: KeyboardEvent) => void; onKeyDown?: React.KeyboardEventHandler<HTMLDivElement>; testId?: string; closeLabel?: string; closeClassName?: string }) {
  const heading = <Dialog.Title className="font-display text-xl font-bold">{title}</Dialog.Title>;
  const centered = "fixed inset-0 z-50 m-auto h-fit w-[calc(100%-2rem)] rounded-card border border-rule bg-card shadow-xl";
  return <Dialog.Root open={open} onOpenChange={onOpenChange}>
    <Dialog.Portal>
      <Dialog.Overlay className={drawer ? "dashboard-overlay" : "fixed inset-0 z-40 bg-slate-950/60"} />
      <Dialog.Content data-testid={testId} onKeyDown={onKeyDown} onOpenAutoFocus={onOpenAutoFocus} onCloseAutoFocus={(event) => {
        if (returnFocus) { event.preventDefault(); returnFocus(); }
      }} onEscapeKeyDown={(event) => {
        onEscapeKeyDown?.(event);
        if (!dismissible) event.preventDefault();
      }}
        onInteractOutside={(event) => { if (!dismissible) event.preventDefault(); }} className={drawer ? "ui-dialog ui-drawer [overflow-wrap:anywhere]" : framed ? centered + " flex max-h-[calc(100dvh-2rem)] max-w-2xl flex-col overflow-hidden" : `${centered} p-5 sm:p-7 ${fitContent ? "max-w-3xl" : wide ? "max-h-[96dvh] max-w-[90rem] overflow-y-auto" : compact ? "max-h-[85dvh] max-w-sm overflow-y-auto" : "max-h-[85vh] max-w-3xl overflow-y-auto"}`}>
        <div className={preview ? "grid gap-5 lg:h-[76dvh] lg:grid-cols-[minmax(0,1fr)_21rem]" : framed ? "contents" : undefined}>
          {preview}
          <div className={preview ? "min-w-0 [overflow-wrap:anywhere] lg:overflow-y-auto lg:pr-2" : framed ? "contents" : undefined}>
            <div className={framed ? "flex shrink-0 items-start justify-between gap-3 border-b border-rule px-4 py-3.5 sm:px-6" : "flex items-start justify-between gap-4"}>
              <div>{titleAside ? <div className="flex items-center gap-1">{heading}{titleAside}</div> : heading}
                <Dialog.Description className="mt-1 text-sm text-muted">{description}</Dialog.Description></div>
              {dismissible && <Dialog.Close asChild><Button variant="ghost" className={closeClassName ?? (framed ? "size-8 min-h-0 p-0 text-xl leading-none" : undefined)} aria-label={closeLabel} data-testid={testId && testId + "-close-button"}>×</Button></Dialog.Close>}
            </div>
            <div className={framed ? "contents" : "mt-5"}>{children}</div>
          </div>
        </div>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
