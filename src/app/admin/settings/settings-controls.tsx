"use client";

import { Bell, FlaskConical, Globe, LoaderCircle, Plug, RotateCcw, Save } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";
import { SegmentedTabs, TabPanel } from "../ui/animated-tabs";
import { settingsButton, settingsField } from "./styles";
import { useConfirm } from "../ui/confirm-dialog";

const tabs = [
  { id: "identitas", label: "Identitas", icon: Globe },
  { id: "kanal", label: "Kanal pengiriman", icon: Plug },
  { id: "notifikasi", label: "Notifikasi", icon: Bell },
  { id: "lab", label: "Lab Latihan", icon: FlaskConical },
] as const;

type Tab = typeof tabs[number]["id"];

function activeTab(params: Pick<URLSearchParams, "get" | "has">, hasOtp: boolean, hasLab: boolean): Tab {
  const selected = params.get("tab") ?? (params.has("practice") ? "lab" : params.has("delivery") ? "notifikasi" : "identitas");
  if (selected === "notifikasi" || (selected === "kanal" && hasOtp) || (selected === "lab" && hasLab)) return selected;
  return "identitas";
}

function hasChanges(form: HTMLFormElement) {
  return Array.from(form.elements).some(control => {
    if (control instanceof HTMLInputElement) {
      if (!control.name || control.name === "target") return false;
      return control.type === "checkbox"
        ? control.checked !== control.defaultChecked
        : control.value !== control.defaultValue;
    }
    if (control instanceof HTMLTextAreaElement) return control.value !== control.defaultValue;
    if (control instanceof HTMLSelectElement) {
      const options = Array.from(control.options);
      const initial = options.find(option => option.defaultSelected) ?? options[0];
      return control.value !== initial?.value;
    }
    return false;
  });
}

export function SettingsTabs({ panels }: { panels: Partial<Record<Tab, ReactNode>> }) {
  const params = useSearchParams();
  const { ask, dialog } = useConfirm();
  const items = tabs.filter(tab => panels[tab.id] != null);
  const hasOtp = panels.kanal != null;
  const hasLab = panels.lab != null;
  const value = activeTab(params, hasOtp, hasLab);
  const panel = useRef<HTMLDivElement>(null);
  const allowTabChange = useCallback(async () => {
    const forms = panel.current?.querySelectorAll<HTMLFormElement>("[data-active-settings] form");
    return !forms || !Array.from(forms).some(hasChanges) || await ask({
      testId: "settings-switch-tab-dialog",
      title: "Pindah tab pengaturan?",
      description: "Perubahan belum disimpan. Isian tetap ada selama halaman ini terbuka.",
      variant: "warning",
      cancelLabel: "Lanjut mengedit",
      confirmLabel: "Pindah tab",
    });
  }, [ask]);

  useEffect(() => {
    const current = new URL(window.location.href);
    async function onPopState() {
      const next = new URL(window.location.href);
      if (current.pathname === next.pathname && value !== activeTab(next.searchParams, hasOtp, hasLab) && !(await allowTabChange())) {
        window.history.pushState(null, "", current);
      }
    }
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [allowTabChange, hasLab, hasOtp, value]);

  async function select(tab: Tab) {
    if (tab === value || !(await allowTabChange())) return;
    const url = new URL(window.location.href);
    url.searchParams.set("tab", tab);
    url.hash = "";
    window.history.pushState(null, "", url);
  }

  return <div className="min-w-0 space-y-6">
    {dialog}
    <div className="[&_[role=tab]]:min-h-10 [&_[role=tab]]:gap-2 max-sm:[&_[role=tablist]]:w-full max-sm:[&_[role=tablist]]:overflow-hidden
      max-sm:[&_.ui-segmented-track]:grid max-sm:[&_.ui-segmented-track]:w-full max-sm:[&_.ui-segmented-track]:grid-cols-2
      max-sm:[&_.ui-segmented-thumb]:hidden max-sm:[&_[role=tab]]:whitespace-normal max-sm:[&_[role=tab]]:text-left
      max-sm:[&_[aria-selected=true]]:bg-card">
      <SegmentedTabs group="settings" label="Bagian pengaturan" value={value}
        items={items.map(tab => ({ ...tab, onSelect: () => void select(tab.id), testId: `settings-${tab.id}-tab` }))} />
    </div>
    <div ref={panel}>
      <TabPanel group="settings" value={value}>
        {items.map(tab => <div key={tab.id} hidden={tab.id !== value}
          data-active-settings={tab.id === value ? "" : undefined}>{panels[tab.id]}</div>)}
      </TabPanel>
    </div>
  </div>;
}

function SaveBar({ dirty, onCancel, testId }: { dirty: boolean; onCancel: () => void; testId?: string }) {
  const { pending } = useFormStatus();
  return <div hidden={!dirty && !pending} className="sticky bottom-0 z-10 rounded-card border border-rule bg-card p-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-sm text-muted" role="status">{pending ? "Menyimpan…" : "Perubahan belum disimpan."}</p>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" className={settingsButton} disabled={pending} data-testid="settings-changes-cancel-button" onClick={onCancel}>
          <RotateCcw size={16} aria-hidden="true" />Batalkan
        </Button>
        <Button type="submit" className={settingsButton} data-testid={testId ?? "settings-changes-save-button"} disabled={pending}>
          {pending ? <LoaderCircle size={16} aria-hidden="true" className="motion-safe:animate-spin" /> : <Save size={16} aria-hidden="true" />}Simpan
        </Button>
      </div>
    </div>
  </div>;
}

export function SettingsForm({ action, children, saveTestId, tour }: {
  action: (data: FormData) => Promise<void>; children: ReactNode; saveTestId?: string; tour?: string;
}) {
  const form = useRef<HTMLFormElement>(null);
  const [dirty, setDirty] = useState(false);
  function sync() {
    if (form.current) setDirty(hasChanges(form.current));
  }
  return <form ref={form} action={action} data-tour={tour} className="space-y-6 text-sm"
    onChange={sync} onReset={() => requestAnimationFrame(sync)}>
    {children}
    <SaveBar dirty={dirty} testId={saveTestId} onCancel={() => { form.current?.reset(); sync(); }} />
  </form>;
}

export function DescriptionField({ initial }: { initial: string }) {
  const [length, setLength] = useState(initial.length);
  const input = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const form = input.current?.form;
    function reset() {
      requestAnimationFrame(() => setLength(input.current?.value.length ?? 0));
    }
    form?.addEventListener("reset", reset);
    return () => form?.removeEventListener("reset", reset);
  }, []);
  return <label className="block font-medium">Deskripsi
    <textarea ref={input} className={`${settingsField} h-auto min-h-20 py-2 font-normal`} name="description"
      defaultValue={initial} maxLength={320} aria-describedby="settings-description-count"
      onChange={event => setLength(event.currentTarget.value.length)} />
    <span id="settings-description-count" className="mt-1 block text-right text-xs font-normal tabular-nums text-muted">{length}/320</span>
  </label>;
}
