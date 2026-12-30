"use client";

import { useEffect, useId, useState, useSyncExternalStore, type ComponentProps, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { useSearchParams } from "next/navigation";
import { Bell, FlaskConical, Globe, LoaderCircle, Plug, RotateCcw, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useDashboardEnglish } from "../language";
import { useConfirm } from "../ui/confirm-dialog";
import { SegmentedTabs, TabPanel } from "../ui/animated-tabs";
import { field } from "../client";
import { settingsLabel } from "./settings-fields";

export const control = "h-10 rounded-lg text-sm";

export function Copy({ children, en }: { children: string; en: string }) {
  return useDashboardEnglish() ? en : children;
}

const anchorTabs: Record<string, string> = {
  "#otp-delivery": "channels",
  "#submission-delivery": "notifications",
  "#practice-settings": "lab",
};

function subscribeToHash(change: () => void) {
  window.addEventListener("hashchange", change);
  window.addEventListener("popstate", change);
  return () => {
    window.removeEventListener("hashchange", change);
    window.removeEventListener("popstate", change);
  };
}

export function SettingsTabs({ identity, channels, notifications, lab }: {
  identity: ReactNode; channels: ReactNode; notifications: ReactNode; lab: ReactNode;
}) {
  const english = useDashboardEnglish();
  const { ask, dialog } = useConfirm();
  const query = useSearchParams();
  const hash = useSyncExternalStore(subscribeToHash, () => window.location.hash, () => "");
  const tabs = [
    { id: "identity", icon: Globe, label: english ? "Identity" : "Identitas", content: identity },
    { id: "channels", icon: Plug, label: english ? "Delivery channels" : "Kanal pengiriman", content: channels },
    { id: "notifications", icon: Bell, label: english ? "Notifications" : "Notifikasi", content: notifications },
    { id: "lab", icon: FlaskConical, label: english ? "Practice Lab" : "Lab Latihan", content: lab },
  ].filter(tab => tab.content);
  // Existing server actions redirect with result parameters rather than a tab.
  const requested = query.get("tab") ?? (query.has("practice") ? "lab" : query.has("delivery") ? "notifications" : anchorTabs[hash] ?? "identity");
  const active = tabs.find(tab => tab.id === requested) ?? tabs[0];

  useEffect(() => {
    function warn(event: BeforeUnloadEvent) {
      if (!document.querySelector('#settings-tabs [data-settings-dirty="true"]')) return;
      event.preventDefault();
      event.returnValue = true;
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  async function select(id: string) {
    if (id === active.id || document.querySelector('#settings-tabs [data-settings-pending="true"]')) return;
    if (document.querySelector('#settings-tabs [data-settings-dirty="true"]') && !(await ask({
      testId: "settings-discard-tab-dialog",
      title: english ? "Discard changes?" : "Buang perubahan?",
      description: english ? "Switching tabs will discard your unsaved changes."
        : "Jika berpindah tab sekarang, perubahan yang belum disimpan akan hilang.",
      variant: "discard",
      cancelLabel: english ? "Keep editing" : "Lanjut mengedit",
      confirmLabel: english ? "Discard changes" : "Buang perubahan",
    }))) return;
    window.history.replaceState(null, "", "?tab=" + id);
  }

  return <div id="settings-tabs" className="min-w-0 space-y-6">
    {dialog}
    <div className="max-sm:[&_[role=tablist]]:w-full max-sm:[&_.ui-segmented-track]:w-full max-sm:[&_[role=tab]]:min-w-0
      max-sm:[&_[role=tab]]:flex-1 max-sm:[&_[role=tab]]:flex-col max-sm:[&_[role=tab]]:justify-center
      max-sm:[&_[role=tab]]:self-stretch max-sm:[&_[role=tab]]:whitespace-normal max-sm:[&_[role=tab]]:px-1
      max-sm:[&_[role=tab]]:text-center max-sm:[&_[role=tab]]:text-xs">
      <SegmentedTabs group="settings" label={english ? "Settings sections" : "Bagian pengaturan"} value={active.id}
        items={tabs.map(({ id, icon, label }) => ({ id, icon, label, onSelect: () => select(id) }))} />
    </div>
    <TabPanel group="settings" value={active.id}>
      <div key={active.id} className="space-y-6">{active.content}</div>
    </TabPanel>
  </div>;
}

function SaveBar({ dirty, testId }: { dirty: boolean; testId?: string }) {
  const { pending } = useFormStatus();
  if (!dirty && !pending) return null;
  return <div className="sticky bottom-3 z-10" data-settings-pending={pending}>
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-rule bg-card p-3 shadow-sm">
      <span role="status" className="text-sm text-muted">{pending
        ? <Copy en="Saving…">Menyimpan…</Copy>
        : <Copy en="Unsaved changes">Ada perubahan belum disimpan</Copy>}</span>
      <div className="ml-auto flex flex-wrap gap-2">
        <Button className={control} type="reset" variant="outline" disabled={pending} data-testid="settings-changes-cancel-button">
          <RotateCcw size={16} aria-hidden /><Copy en="Discard">Batalkan</Copy>
        </Button>
        <Button className={control} type="submit" disabled={pending} data-testid={testId ?? "settings-changes-save-button"}>
          {pending ? <LoaderCircle size={16} aria-hidden className="motion-safe:animate-spin" /> : <Save size={16} aria-hidden />}
          <Copy en="Save">Simpan</Copy>
        </Button>
      </div>
    </div>
  </div>;
}

export function SettingsForm({ children, saveTestId, ...props }: ComponentProps<"form"> & { saveTestId?: string }) {
  const [dirty, setDirty] = useState(false);
  return <form {...props} className="grid min-w-0 gap-6" data-settings-dirty={dirty}
    onChange={event => {
      const controls = Array.from(event.currentTarget.elements);
      setDirty(controls.some(input => {
        if (input instanceof HTMLInputElement) {
          return input.type === "checkbox" ? input.checked !== input.defaultChecked : input.value !== input.defaultValue;
        }
        return input instanceof HTMLTextAreaElement && input.value !== input.defaultValue;
      }));
    }} onReset={() => setDirty(false)}>
    {children}
    <SaveBar dirty={dirty} testId={saveTestId} />
  </form>;
}

export function DescriptionField({ value }: { value: string }) {
  const id = useId();
  const [length, setLength] = useState(value.length);
  return <div className="min-w-0" onInput={event => {
    if (event.target instanceof HTMLTextAreaElement) setLength(event.target.value.length);
  }}>
    <label className={settingsLabel} htmlFor={id}><Copy en="Description">Deskripsi</Copy></label>
    <textarea id={id} className={field + " block text-sm"} name="description" defaultValue={value}
      maxLength={320} rows={3} aria-describedby={id + "-count"} ref={node => {
        const form = node?.form;
        if (!form) return;
        const reset = () => setLength(node.defaultValue.length);
        form.addEventListener("reset", reset);
        return () => form.removeEventListener("reset", reset);
      }} />
    <p id={id + "-count"} className="mt-1 text-right text-xs tabular-nums text-muted">{length}/320</p>
  </div>;
}

export function SettingsSwitch({ children, hint, ...props }: ComponentProps<"input"> & { hint?: ReactNode }) {
  const id = useId();
  return <div className="flex min-w-0 items-start justify-between gap-4">
    <div className="min-w-0">
      <label htmlFor={id} className="cursor-pointer text-sm font-medium">{children}</label>
      {hint && <p id={id + "-hint"} className="mt-1 text-sm text-muted">{hint}</p>}
    </div>
    <div className="relative shrink-0">
      <input {...props} id={id} className="peer sr-only" type="checkbox" role="switch" aria-describedby={hint ? id + "-hint" : undefined} />
      <label htmlFor={id} aria-hidden="true" className="block h-6 w-11 cursor-pointer rounded-full border border-muted bg-paper
        after:absolute after:left-1 after:top-1 after:size-4 after:rounded-full after:bg-muted after:content-['']
        peer-checked:border-accent peer-checked:bg-accent peer-checked:after:translate-x-5 peer-checked:after:bg-[var(--color-on-accent)]
        peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-focus" />
    </div>
  </div>;
}
