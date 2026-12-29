"use client";

import type { Editor } from "@tiptap/core";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/dialog";
import { bulletLibrary, bulletSymbol } from "@/editor/appearance";
import { setBullet, setListStyle } from "@/editor/format-commands";
import { listPresets } from "@/editor/list-presets";
import { field } from "../../client";
import { shortcutFor } from "./shortcuts";
import { ToolbarControl, ToolbarPopup } from "./toolbar-controls";
import { ToolbarIcon } from "./toolbar-icons";

function Presets({ editor, type, close }: { editor: Editor; type: keyof typeof listPresets; close: () => void }) {
  const { $from } = editor.state.selection;
  let current: string | undefined;
  for (let depth = $from.depth; depth > 0; depth--) {
    const node = $from.node(depth);
    if (node.type.name === type && node.attrs.listPreset) {
      current = node.attrs.listPreset;
      break;
    }
  }
  return <div className="grid grid-cols-3 gap-1.5" role="group" aria-label={type === "bulletList" ? "Preset bullet" : "Preset penomoran"}>
    {Object.entries(listPresets[type]).map(([preset, markers]) => <Button key={preset} variant="outline"
      className="min-h-14 min-w-0 flex-col items-stretch gap-0 px-2 py-1 font-mono text-xs aria-pressed:border-accent aria-pressed:text-accent"
      aria-label={markers.join(" → ")} aria-pressed={current === preset}
      onClick={() => {
        close();
        setListStyle(editor, type, { listPreset: preset, ...(type === "bulletList" ? { bullet: null } : {}) });
      }}>
      {markers.map((marker: string, level: number) => <span key={level} aria-hidden="true" className="flex items-center gap-1 leading-4"
        style={{ paddingInlineStart: level * 5 }}>
        {marker}<span className="h-px min-w-2 flex-1 bg-current opacity-50" />
      </span>)}
    </Button>)}
  </div>;
}

export function NumberedListTools({ editor }: { editor: Editor }) {
  const active = editor.isActive("orderedList");
  return <div role="group" aria-label="Numbered List" className="inline-flex items-center">
    <ToolbarControl label="Numbered list" active={active} aria-pressed={active}
      onClick={() => editor.chain().focus().toggleOrderedList().run()}><ToolbarIcon name="orderedList" /></ToolbarControl>
    <ToolbarPopup label="Preset numbered list" active={active} compact trigger={<ToolbarIcon name="chevron" small />}>
      {(close) => <div className="w-56 max-w-full"><Presets editor={editor} type="orderedList" close={close} /></div>}
    </ToolbarPopup>
  </div>;
}

function BulletMenu({ editor, close, define }: { editor: Editor; close: () => void; define: () => void }) {
  const active = editor.isActive("bulletList");
  const current = editor.getAttributes("bulletList").bullet;
  const [checklist, setChecklist] = useState(false);

  return <div className="flex max-w-full flex-wrap items-end gap-2">
    <div className="w-52 max-w-full space-y-2">
      <Presets editor={editor} type="bulletList" close={close} />
      <div className="grid grid-cols-7 gap-1" role="group" aria-label="Simbol bullet">
        {bulletLibrary.map(([mark, label]) => <Button key={mark} variant="outline" className="min-h-7 min-w-0 px-1 py-1"
          title={label} aria-label={label} aria-pressed={active && current === mark}
          onClick={() => { close(); setBullet(editor, mark); }}>{mark}</Button>)}
      </div>
      <Button variant="ghost" className="w-full justify-start px-2 py-1 text-xs"
        onClick={() => { close(); if (active) editor.chain().focus().toggleBulletList().run(); else editor.commands.focus(); }}>
        None ({shortcutFor("Bullet list", true).split(" / ")[0]})
      </Button>
      <Button variant="ghost" className="w-full justify-start px-2 py-1 text-xs"
        onClick={() => { close(); define(); }}>Define New Bullet...</Button>
      <Button variant="ghost" className="w-full justify-between border-t border-rule px-2 py-1 text-xs"
        aria-expanded={checklist} onClick={() => setChecklist(!checklist)}
        onKeyDown={(event) => { if (event.key === "ArrowRight") { event.preventDefault(); setChecklist(true); } }}>
        <span className="flex items-center gap-2"><ToolbarIcon name="taskList" small />Checklist menu</span>
        <ToolbarIcon name="next" small />
      </Button>
    </div>
    {checklist && <div role="group" aria-label="Checklist menu" className="grid w-40 max-w-full gap-1 rounded-md border border-rule bg-card p-1">
      {[true, false].map((strikeChecked) => <Button key={String(strikeChecked)} variant="ghost" className="justify-start px-2 py-1 text-xs"
        aria-pressed={editor.isActive("taskList") && (editor.getAttributes("taskList").strikeChecked === true) === strikeChecked}
        onClick={() => { close(); setListStyle(editor, "taskList", { strikeChecked }); }}>
        <ToolbarIcon name="taskList" small /><span className={strikeChecked ? "line-through" : ""}>{strikeChecked ? "Dengan coretan" : "Tanpa coretan"}</span>
      </Button>)}
    </div>}
  </div>;
}

export function BulletTools({ editor }: { editor: Editor }) {
  const active = editor.isActive("bulletList");
  const current = editor.getAttributes("bulletList").bullet ?? "•";
  const [define, setDefine] = useState(false);
  const [symbol, setSymbol] = useState("");

  return <div role="group" aria-label="Bullet List" className="inline-flex items-center">
    <ToolbarControl label="Bullet list" active={active} aria-pressed={active}
      onClick={() => editor.chain().focus().toggleBulletList().run()}><ToolbarIcon name="bulletList" /></ToolbarControl>
    <ToolbarPopup label="Bullet Library" active={active} compact trigger={<ToolbarIcon name="chevron" small />}>
      {(close) => <BulletMenu editor={editor} close={close}
        define={() => { setSymbol(bulletSymbol(current) ?? ""); setDefine(true); }} />}
    </ToolbarPopup>
    {define && <Modal title="Define New Bullet" description="Pilih satu karakter atau simbol." open onOpenChange={setDefine}>
      <form className="space-y-3" onSubmit={(event) => {
        event.preventDefault();
        const value = bulletSymbol(symbol);
        if (value) { setBullet(editor, value); setDefine(false); }
      }}>
        <label className="block">Simbol bullet<input className={field} required maxLength={24} value={symbol}
          onChange={(event) => setSymbol(event.target.value)} /></label>
        <Button type="submit" disabled={!bulletSymbol(symbol)}>Terapkan</Button>
      </form>
    </Modal>}
  </div>;
}
