"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { shortcutFor } from "./posts/editor/shortcuts";

export const dashboardShortcutKeys = {
  search: "k",
  help: "?",
  dismiss: "Escape",
  previousResult: "ArrowUp",
  nextResult: "ArrowDown",
  openResult: "Enter",
} as const;

const keyLabels: Record<string, string> = { Escape: "Esc", ArrowUp: "↑", ArrowDown: "↓" };
const subscribe = () => () => {};
const isApple = () => /Mac|iPhone|iPad|iPod/i.test(navigator.platform);

export function KeyboardShortcuts({ english, editor, open, onOpenChange, restoreFocus }: {
  english: boolean;
  editor: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  restoreFocus: () => void;
}) {
  const apple = useSyncExternalStore(subscribe, isApple, () => false);
  const modifier = apple ? "⌘" : "Ctrl";
  const key = dashboardShortcutKeys;
  const title = english ? "Keyboard shortcuts" : "Pintasan keyboard";
  const groups = [
    {
      title: english ? "Anywhere" : "Di mana saja",
      rows: [
        [english ? "Search pages and actions" : "Cari halaman dan aksi", [modifier, key.search.toUpperCase()]],
        [english ? "Open this shortcut guide" : "Buka daftar pintasan ini", [key.help]],
        [english ? "Close a dialog, menu, or guide" : "Tutup dialog, menu, atau panduan", [key.dismiss]],
      ],
    },
    {
      title: english ? "Search palette" : "Palet pencarian",
      rows: [
        [english ? "Select a result" : "Pilih hasil", [key.previousResult, key.nextResult]],
        [english ? "Open selected result" : "Buka hasil terpilih", [key.openResult]],
        [english ? "Close search" : "Tutup pencarian", [key.dismiss]],
      ],
    },
    ...(editor ? [{
      title: english ? "Article editor" : "Editor artikel",
      rows: [[english ? "Open all shortcuts from the editor" : "Buka panduan lengkap dari editor", shortcutFor("Bantuan shortcut").split("+")]] as const,
    }] : []),
  ] as const;

  return <Dialog.Root open={open} onOpenChange={onOpenChange}>
    <Dialog.Portal>
      <Dialog.Overlay className="dashboard-overlay" />
      <Dialog.Content lang={english ? "en" : "id"} className="dashboard-shortcuts-panel fixed inset-y-4 right-4 flex w-[380px] max-w-[calc(100vw-2rem)] max-h-[calc(100dvh-2rem)] flex-col overflow-y-auto overscroll-contain rounded-2xl border border-rule bg-card text-ink shadow-xl sm:w-[420px]"
        data-testid="admin-keyboard-shortcuts-dialog" onCloseAutoFocus={event => {
          event.preventDefault();
          restoreFocus();
        }}>
        <div className="flex items-center justify-between gap-3 border-b border-rule px-5 py-3">
          <Dialog.Title className="text-lg font-bold">{title}</Dialog.Title>
          <Dialog.Close asChild>
            <Button variant="ghost" className="size-11 min-w-0 shrink-0 p-0" aria-label={english ? "Close" : "Tutup"}>
              <X size={18} aria-hidden="true" />
            </Button>
          </Dialog.Close>
        </div>
        <Dialog.Description className="sr-only">{english ? "Shortcuts available in the Blog Dashboard." : "Pintasan yang tersedia di Blog Dashboard."}</Dialog.Description>
        <div className="space-y-6 px-5 py-5">
          {groups.map(group => <section key={group.title}>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">{group.title}</h3>
            <dl className="divide-y divide-rule">
              {group.rows.map(([label, keys]) => <div key={label} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <dt>{label}</dt>
                <dd className="flex shrink-0 gap-1">
                  {keys.map(value => <kbd key={value} className="rounded-md border border-rule bg-paper px-1.5 py-0.5 font-mono text-[11px] font-medium shadow-[0_1px_0_rgba(0,0,0,0.06)]">{keyLabels[value] ?? value}</kbd>)}
                </dd>
              </div>)}
            </dl>
          </section>)}
        </div>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
