"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/dialog";
import { field } from "../../client";
import { generalOptions, type Preferences } from "./preferences";

export function PreferencesDialog({ value, save, close }: { value: Preferences; save: (value: Preferences) => void; close: () => void }) {
  const [tab, setTab] = useState<"General" | "Substitutions">("General");
  const [draft, setDraft] = useState(value);
  const [replace, setReplace] = useState("");
  const [replacement, setReplacement] = useState("");

  function addRule() {
    const input = replace.trim();
    if (!input || !replacement || draft.substitutions.some((rule) => rule.replace === input)) return;
    setDraft({ ...draft, substitutions: [{ id: crypto.randomUUID(), replace: input, with: replacement, enabled: true }, ...draft.substitutions] });
    setReplace("");
    setReplacement("");
  }
  function editRule(id: string, changes: Partial<Preferences["substitutions"][number]>) {
    setDraft({ ...draft, substitutions: draft.substitutions.map((rule) => rule.id === id ? { ...rule, ...changes } : rule) });
  }

  return <Modal title="Preferences" description="Pengaturan pengetikan di Compose View." open onOpenChange={(open) => { if (!open) close(); }}>
    <div role="tablist" aria-label="Preferences" className="flex gap-2 border-b border-rule" onKeyDown={(event) => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      const next = event.key === "Home" ? "General" : event.key === "End" ? "Substitutions" : tab === "General" ? "Substitutions" : "General";
      setTab(next);
      event.currentTarget.querySelector<HTMLButtonElement>("#preferences-tab-" + next)?.focus();
    }}>
      {(["General", "Substitutions"] as const).map((name) =>
        <Button key={name} variant="ghost" type="button" role="tab" id={"preferences-tab-" + name}
          aria-controls="preferences-panel" tabIndex={name === tab ? 0 : -1} aria-selected={name === tab}
          className={name === tab ? "rounded-b-none border-b-2 border-accent text-accent" : ""} onClick={() => setTab(name)}>{name}</Button>)}
    </div>
    <div id="preferences-panel" role="tabpanel" aria-labelledby={"preferences-tab-" + tab} className="my-4 grid gap-3">
      {tab === "General" ? generalOptions.map(([key, label]) => <label key={key} className="flex items-center gap-2 text-sm">
        <input type="checkbox" className="accent-accent" checked={draft[key]} onChange={(event) => setDraft({ ...draft, [key]: event.target.checked })} />{label}
      </label>) : <>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="accent-accent" checked={draft.automatic} onChange={(event) => setDraft({ ...draft, automatic: event.target.checked })} />
          Automatic substitution
        </label>
        <form className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-2" onSubmit={(event) => { event.preventDefault(); addRule(); }}>
          <label className="text-sm">Replace<input className={field} required maxLength={80} value={replace} onChange={(event) => setReplace(event.target.value)} /></label>
          <label className="text-sm">With<input className={field} required maxLength={80} value={replacement} onChange={(event) => setReplacement(event.target.value)} /></label>
          <Button type="submit" disabled={!replace.trim() || !replacement || draft.substitutions.some((rule) => rule.replace === replace.trim())}>Tambah</Button>
        </form>
        <div aria-label="Aturan substitusi" className="grid max-h-[36dvh] gap-2 overflow-y-auto px-1">
          {draft.substitutions.map((rule, index) => <div key={rule.id} className="grid grid-cols-[auto_minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-2">
            <input className="accent-accent" type="checkbox" aria-label={"Aktifkan aturan " + (index + 1)} checked={rule.enabled}
              onChange={(event) => editRule(rule.id, { enabled: event.target.checked })} />
            <input className={field} aria-label={"Replace " + (index + 1)} value={rule.replace} maxLength={80}
              onChange={(event) => editRule(rule.id, { replace: event.target.value })} />
            <input className={field} aria-label={"With " + (index + 1)} value={rule.with} maxLength={80}
              onChange={(event) => editRule(rule.id, { with: event.target.value })} />
            <Button type="button" variant="ghost" aria-label={"Hapus aturan " + (index + 1)}
              onClick={() => setDraft({ ...draft, substitutions: draft.substitutions.filter(({ id }) => id !== rule.id) })}>×</Button>
          </div>)}
        </div>
      </>}
    </div>
    <div className="flex justify-end gap-2">
      <Button variant="outline" onClick={close}>Batal</Button>
      <Button onClick={() => save(draft)}>Simpan</Button>
    </div>
  </Modal>;
}
