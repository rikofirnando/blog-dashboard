"use client";

import { useRouter } from "next/navigation";
import * as Dialog from "@radix-ui/react-dialog";
import { LoaderCircle, X } from "lucide-react";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useDashboardEnglish } from "../language";
import { Action } from "./controls";

export function PanelDialog({ trigger, title, description, dirty, drawer, children, testId }: {
  trigger: ReactNode; title: string; description: string; dirty?: boolean; drawer?: boolean; children: ReactNode; testId: string;
}) {
  const en = useDashboardEnglish();
  const [open, setOpen] = useState(false);
  return <Dialog.Root open={open} onOpenChange={next => {
    if (next || !dirty || confirm(en ? "Discard changes?" : "Buang perubahan?")) setOpen(next);
  }}>
    <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>
    <Dialog.Portal>
      <Dialog.Overlay className="dashboard-overlay" />
      <Dialog.Content data-testid={testId} className={drawer ? "ui-dialog ui-drawer" : "ui-dialog"}>
        <div className="flex items-center justify-between gap-2">
          <Dialog.Title className="text-lg font-semibold">{title}</Dialog.Title>
          <Dialog.Close asChild><Action variant="ghost" aria-label={en ? "Close" : "Tutup"}><X /></Action></Dialog.Close>
        </div>
        <Dialog.Description className="mb-4 text-muted">{description}</Dialog.Description>
        {children}
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}

type Notice = { message: string; error?: boolean; undo?: () => void };
const channel = "dashboard-toast";
export function toast(notice: Notice) {
  window.dispatchEvent(new CustomEvent(channel, { detail: notice }));
}

export function ToastRegion() {
  const [items, setItems] = useState<(Notice & { id: number })[]>([]);
  const en = useDashboardEnglish();
  const serial = useRef(0);
  function remove(id: number) { setItems(list => list.filter(item => item.id !== id)); }
  useEffect(() => {
    const timers = new Set<number>();
    function receive(event: Event) {
      const notice = (event as CustomEvent<Notice>).detail;
      const id = ++serial.current;
      setItems(list => [...list, { ...notice, id }]);
      if (!notice.error) {
        const timer = window.setTimeout(() => { timers.delete(timer); remove(id); }, 4000);
        timers.add(timer);
      }
    }
    window.addEventListener(channel, receive);
    return () => { window.removeEventListener(channel, receive); timers.forEach(timer => clearTimeout(timer)); };
  }, []);
  return <div aria-live="polite" className="ui-toast" data-testid="dashboard-toast-region">
    {items.slice(-3).map(({ message, error, undo, id }) => <div key={id} role={error ? "alert" : "status"}>
      <span className="min-w-0 flex-1 break-words">{message}</span>
      {undo && <Action variant="secondary" onClick={() => { remove(id); undo(); }}>{en ? "Undo" : "Urungkan"}</Action>}
      <Action variant="ghost" aria-label={en ? "Dismiss" : "Tutup"} onClick={() => remove(id)}><X /></Action>
    </div>)}
  </div>;
}

export function LoadState({ loading, refreshing, error, retry, empty, action, skeleton, children }: {
  loading?: boolean; refreshing?: boolean; error?: string; retry?: () => void; empty?: string;
  action?: ReactNode; skeleton?: ReactNode; children?: ReactNode;
}) {
  const en = useDashboardEnglish();
  if (loading) return <div role="status" aria-busy="true"><span className="sr-only">{en ? "Loading" : "Memuat"}</span>
    {skeleton ?? <div className="h-12 rounded-control bg-ui-surface-2 motion-safe:animate-pulse" />}</div>;
  if (error) return <div role="alert" className="grid justify-items-start gap-2 p-2">{error}
    {retry && <Action variant="secondary" onClick={retry}>{en ? "Try again" : "Coba lagi"}</Action>}</div>;
  if (empty) return <div role="status" className="grid justify-items-start gap-2 p-2">{empty}{action}</div>;
  if (!refreshing) return children;
  return <div aria-busy="true" className="relative"><LoaderCircle className="absolute right-2 top-2 size-4 motion-safe:animate-spin" />
    <div className="opacity-60">{children}</div></div>;
}

export function CollectionLoading({ page, grid }: { page: string; grid?: boolean }) {
  return <div data-testid={page + "-data-loading"}>
    <LoadState loading skeleton={<div aria-hidden="true" className={grid
      ? "grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
      : "divide-y divide-rule rounded-panel border border-rule bg-card"}>
      {[1, 2, 3, 4].map(row => <div key={row} className={grid ? "aspect-[4/3] rounded-panel bg-ui-surface-2 motion-safe:animate-pulse" : "p-4"}>
        {!grid && <div className="h-4 w-2/3 rounded bg-ui-surface-2 motion-safe:animate-pulse" />}
      </div>)}
    </div>} />
  </div>;
}

export function CollectionError({ page, message, englishMessage, reload }: {
  page: string; message: string; englishMessage: string; reload?: () => void;
}) {
  const en = useDashboardEnglish();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return <div data-testid={page + "-data-error"} className="rounded-panel border border-rule bg-card p-4">
    <LoadState error={en ? englishMessage : message} />
    <Action variant="secondary" className="ml-2" disabled={pending}
      onClick={reload ?? (() => startTransition(() => router.refresh()))}>
      {pending ? (en ? "Loading…" : "Memuat…") : (en ? "Try again" : "Coba lagi")}
    </Action>
  </div>;
}

export function Tooltip({ label, children }: { label: string; children: ReactNode }) {
  const [position, setPosition] = useState<{ left: number; top: number }>();
  function show(event: React.SyntheticEvent<HTMLElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    setPosition({ left: Math.min(rect.right + 8, window.innerWidth - 180), top: Math.max(4, rect.top) });
  }
  return <span className="block" onFocus={show} onMouseEnter={show} onBlur={() => setPosition(undefined)}
    onMouseLeave={() => setPosition(undefined)} onKeyDown={event => { if (event.key === "Escape") setPosition(undefined); }}>
    {children}
    {position && createPortal(<span role="tooltip" className="ui-tip" style={position}>{label}</span>, document.body)}
  </span>;
}
