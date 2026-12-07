"use client";

import type { Editor } from "@tiptap/core";
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { headingSixLevel, highlightColor } from "@/editor/extensions";
import { field } from "../../client";
import { callouts, type ToolPanel } from "./commands";
import { hasSelectedText, runClipboard, type EditorClipboard } from "./context-clipboard";

export type MenuPoint = { x: number; y: number; tableCell?: number | null; image?: boolean };
type Action = { label: string; run: () => void; disabled?: boolean; checked?: boolean; icon?: string; color?: string; keepOpen?: boolean };
type Branch = { label: string; items: MenuEntry[] };
type MenuEntry = Action | Branch | null;

const colors = [
  ["Red", "mark-red"], ["Orange", "mark-orange"], ["Yellow", "mark-yellow"],
  ["Green", "mark-green"], ["Blue", "mark-blue"], ["Purple", "mark-purple"],
] as const;

function editorItems(editor: Editor, point: MenuPoint, open: (panel: ToolPanel) => void, clipboard: EditorClipboard, reportError: (message: string) => void): MenuEntry[] {
  const chain = () => editor.chain().focus();
  const mark = (label: string, name: string): Action => ({ label, run: () => chain().toggleMark(name).run() });
  const selected = hasSelectedText(editor);
  const clipboardAction = (label: string, action: Parameters<typeof runClipboard>[1], disabled = false): Action => ({
    label, disabled, run: () => {
      editor.view.focus();
      reportError("");
      void runClipboard(editor, action, clipboard).then((message) => { if (message) reportError(message); }, () => {
        reportError("Akses clipboard tidak tersedia. Gunakan pintasan keyboard untuk aksi clipboard.");
      });
    },
  });
  const { $from, $to } = editor.state.selection;
  const table = point.tableCell === undefined ? editor.isActive("table") : point.tableCell !== null;
  const tableActions = [
    ["Insert column to the left", "addColumnBefore"],
    ["Insert column to the right", "addColumnAfter"],
    ["Insert row above", "addRowBefore"],
    ["Insert row below", "addRowAfter"],
    ["Delete column", "deleteColumn"],
    ["Delete row", "deleteRow"],
  ] as const;
  return [
    { label: "Add external link", icon: "↗", run: () => open("external-link") },
    null,
    { label: "Format", items: [
      mark("Bold", "bold"), mark("Italic", "italic"), mark("Strikethrough", "strike"),
      { label: "Highlight", items: [
        { label: "Default", color: "transparent", run: () => chain().unsetMark("highlight", { extendEmptyMarkRange: true }).run() },
        ...colors.map(([label, token]) => ({
          label, color: highlightColor(token), run: () => chain().setMark("highlight", { token, color: null }).run(),
        })),
      ] },
      null,
      mark("Code", "code"),
      { label: "Math", run: () => open("inlineMath") },
      { label: "Comment", run: () => open("editorComment") },
      null,
      { label: "Clear formatting", run: () => chain().unsetAllMarks().clearNodes().run() },
    ] },
    { label: "Paragraph", items: [
      { label: "Bullet list", run: () => chain().toggleBulletList().run() },
      { label: "Numbered list", run: () => chain().toggleOrderedList().run() },
      { label: "Task list", run: () => chain().toggleTaskList().run() },
      null,
      ...([2, 3, 4, 5, 6] as const).map((level) => ({
        label: "Heading " + (level - 1), run: () => chain().setHeading({ level }).run(),
      })),
      { label: "Heading 6", run: () => chain().setNode("heading", { level: headingSixLevel }).run() },
      { label: "Body", checked: $from.depth === 1 && $to.depth === 1 && editor.isActive("paragraph"),
        run: () => chain().clearNodes().setParagraph().run() },
      null,
      { label: "Quote", run: () => chain().toggleBlockquote().run() },
    ] },
    { label: "Insert", items: [
      { label: "Footnote", run: () => open("footnote") },
      { label: "Table", run: () => chain().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run() },
      { label: "Callout", run: () => chain().insertContent({
        type: "callout", attrs: { tone: "info", emoji: callouts.info }, content: [{ type: "paragraph" }],
      }).run() },
      { label: "Horizontal rule", run: () => chain().setHorizontalRule().run() },
      null,
      { label: "Code block", run: () => open("code") },
      { label: "Math block", run: () => open("mathBlock") },
      { label: "New base", run: () => {
        const endOfBlock = $to.depth ? $to.after(1) : $to.pos;
        chain().insertContentAt(endOfBlock, { type: "paragraph" }).run();
      } },
    ] },
    ...(table ? [{ label: "Table", items: tableActions.map(([label, method]) => ({
      label, run: () => {
        const action = chain();
        if (typeof point.tableCell === "number") action.setTextSelection(point.tableCell);
        action[method]().run();
      },
    })) }] : []),
    null,
    clipboardAction("Cut", "cut", !selected),
    clipboardAction("Copy", "copy", !selected),
    clipboardAction("Paste", "paste"),
    clipboardAction("Paste as plain text", "plain"),
    { label: "Select all", run: () => chain().selectAll().run() },
  ];
}

const viewportInset = 8;
const clamp = (value: number, limit: number) => Math.max(viewportInset, Math.min(value, limit));

function positionMenu(panel: HTMLDivElement, point: MenuPoint, trigger?: HTMLButtonElement) {
  const { clientWidth, clientHeight } = document.documentElement;
  panel.style.maxHeight = "";
  const { width, height } = panel.getBoundingClientRect();
  const right = clientWidth - viewportInset;
  const bottom = clientHeight - viewportInset;
  const anchor = trigger?.getBoundingClientRect();
  let x = point.x + width <= right ? point.x : point.x - width;
  let y = point.y + height <= bottom ? point.y : point.y - height;
  if (anchor) {
    y = anchor.top;
    if (anchor.right + width - 1 <= right) x = anchor.right - 1;
    else if (anchor.left - width + 1 >= viewportInset) x = anchor.left - width + 1;
    else {
      // Keep the trigger reachable when a second column cannot fit.
      const below = bottom - anchor.bottom + 1;
      const above = anchor.top - viewportInset + 1;
      panel.style.maxHeight = Math.max(above, below) + "px";
      x = anchor.right - width;
      y = below >= above ? anchor.bottom - 1 : anchor.top - panel.offsetHeight + 1;
    }
  }
  panel.style.left = clamp(x, right - width) + "px";
  panel.style.top = clamp(y, bottom - panel.offsetHeight) + "px";
}

function focusItem(panel: HTMLDivElement | null, edge: "first" | "last" = "first") {
  const buttons = panel?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)");
  const button = edge === "first" ? buttons?.[0] : buttons?.[buttons.length - 1];
  button?.focus();
}

function MenuPanel({ label, items, point, trigger, depth = 0, focusOnOpen, run, returnToParent }:
  { label: string; items: MenuEntry[]; point: MenuPoint; trigger?: HTMLButtonElement; depth?: number; focusOnOpen: boolean;
    run: (entry: Action) => void; returnToParent?: () => void }) {
  const panel = useRef<HTMLDivElement>(null);
  const childPanel = useRef<HTMLDivElement>(null);
  const hoverTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [child, setChild] = useState<{ label: string; trigger: HTMLButtonElement; focus: boolean }>();
  const branch = items.find((item): item is Branch => !!item && item.label === child?.label && "items" in item);

  useLayoutEffect(() => {
    const element = panel.current;
    if (!element) return;
    const position = () => positionMenu(element, point, trigger);
    position();
    window.addEventListener("resize", position);
    return () => window.removeEventListener("resize", position);
  }, [point, trigger]);

  useLayoutEffect(() => { if (focusOnOpen) focusItem(panel.current); }, [focusOnOpen]);
  useEffect(() => () => clearTimeout(hoverTimer.current), []);

  function switchChild(next?: typeof child) {
    if (childPanel.current?.contains(document.activeElement)) child?.trigger.focus({ preventScroll: true });
    setChild(next);
  }

  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")];
    const active = buttons.findIndex((button) => button === event.target);
    if (active < 0) return;
    const button = buttons[active];
    switch (event.key) {
      case "ArrowDown": buttons[(active + 1) % buttons.length].focus(); break;
      case "ArrowUp": buttons[(active + buttons.length - 1) % buttons.length].focus(); break;
      case "Home": focusItem(panel.current); break;
      case "End": focusItem(panel.current, "last"); break;
      case "ArrowRight":
        if (button.hasAttribute("aria-haspopup")) button.click();
        break;
      case "ArrowLeft": returnToParent?.(); break;
      default: return;
    }
    event.preventDefault();
  }

  return <>
    <div ref={panel} role="menu" aria-label={label} onKeyDown={navigate}
      onScroll={() => { clearTimeout(hoverTimer.current); switchChild(); }}
      className="fixed max-h-[calc(100dvh-16px)] w-48 max-w-[calc(100vw-16px)] overflow-y-auto rounded-md border border-rule bg-card p-1 text-ink shadow-xl"
      style={{ zIndex: 34 + depth }}>
      {items.map((entry, index) => {
        if (!entry) return <div key={index} role="separator" className="my-1 border-t border-rule" />;
        const hasItems = "items" in entry;
        const expanded = child?.label === entry.label;
        const checked = "checked" in entry ? entry.checked : undefined;
        return <button key={entry.label} type="button" tabIndex={-1} disabled={!hasItems && entry.disabled}
          role={checked === undefined ? "menuitem" : "menuitemcheckbox"} aria-checked={checked}
          aria-haspopup={hasItems ? "menu" : undefined} aria-expanded={hasItems ? expanded : undefined}
          className={"flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm hover:bg-[var(--color-hover)] focus-visible:bg-paper focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--color-focus)] disabled:text-muted disabled:hover:bg-transparent" + (expanded ? " bg-paper text-accent" : "")}
          onPointerEnter={(event) => {
            if (event.pointerType !== "mouse") return;
            clearTimeout(hoverTimer.current);
            if (expanded) return;
            const next = hasItems ? { label: entry.label, trigger: event.currentTarget, focus: false } : undefined;
            if (child) hoverTimer.current = setTimeout(() => switchChild(next), 150);
            else setChild(next);
          }}
          onMouseDown={(event) => event.preventDefault()}
          onClick={(event) => {
            clearTimeout(hoverTimer.current);
            if (!hasItems) run(entry);
            else if (expanded && child.focus) focusItem(childPanel.current);
            else setChild({ label: entry.label, trigger: event.currentTarget, focus: true });
          }}>
          {!hasItems && entry.color && <span aria-hidden="true" className="size-3 shrink-0 rounded-full border border-rule" style={{ backgroundColor: entry.color }} />}
          {!hasItems && entry.icon && <span aria-hidden="true">{entry.icon}</span>}
          <span className="flex-1">{entry.label}</span>
          {hasItems && <span aria-hidden="true">›</span>}
          {checked && <span aria-hidden="true">✓</span>}
        </button>;
      })}
    </div>
    {child && branch && <div ref={childPanel} onPointerEnter={() => clearTimeout(hoverTimer.current)}>
      <MenuPanel key={child.label} label={child.label} items={branch.items} point={point} trigger={child.trigger}
        depth={depth + 1} focusOnOpen={child.focus} run={run}
        returnToParent={() => { child.trigger.focus(); setChild(undefined); }} />
    </div>}
  </>;
}

export function EditorContextMenu({ editor, point, close, open, clipboard, reportError }:
  { editor: Editor; point: MenuPoint; close: () => void; open: (panel: ToolPanel) => void; clipboard: EditorClipboard; reportError: (error: string) => void }) {
  const menu = useRef<HTMLDivElement>(null);
  const popover = useRef<HTMLDivElement>(null);
  const [edit, setEdit] = useState<{ point: MenuPoint; field: "caption" | "alt" }>();
  const imageField = edit?.point === point ? edit.field : undefined;

  useEffect(() => {
    function onPointerDown(event: PointerEvent) {
      if (!menu.current?.contains(event.target as Node)) close();
    }
    function onKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key !== "Escape" && (event.key !== "Tab" || imageField)) return;
      if (event.key === "Escape") event.preventDefault();
      close();
      if (!editor.isDestroyed) editor.view.focus();
    }
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("keydown", onKeyDown, true);
    };
  }, [close, editor, imageField]);

  useLayoutEffect(() => {
    const element = popover.current;
    if (!imageField || !element) return;
    const position = () => positionMenu(element, point);
    position();
    element.querySelector<HTMLInputElement>("input:not([readonly])")?.focus({ preventScroll: true });
    window.addEventListener("resize", position);
    return () => window.removeEventListener("resize", position);
  }, [imageField, point]);

  const attrs = point.image ? editor.getAttributes("resizableImage") : {};
  const items: MenuEntry[] = point.image ? [
    { label: "Perataan", items: ([["left", "Kiri"], ["center", "Tengah"], ["right", "Kanan"]] as const).map(([align, label]) => ({
      label, checked: attrs.align === align, run: () => { editor.chain().focus().updateAttributes("resizableImage", { align }).run(); },
    })) },
    { label: "Caption", keepOpen: true, run: () => setEdit({ point, field: "caption" }) },
    { label: "Alt text", keepOpen: true, run: () => setEdit({ point, field: "alt" }) },
    { label: "Lepas gambar", run: () => { editor.chain().focus().deleteSelection().run(); } },
  ] : editorItems(editor, point, open, clipboard, reportError);

  function saveImage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const values = imageField === "caption" ? { caption: String(form.get("caption") ?? "") }
      : { alt: String(form.get("alt") ?? attrs.alt ?? ""), decorative: form.has("decorative") };
    editor.chain().focus().updateAttributes("resizableImage", values).run();
    close();
  }

  return createPortal(<div ref={menu}>
    {imageField ? <div ref={popover} role="dialog" aria-label={imageField === "caption" ? "Caption" : "Alt text"}
      className="fixed z-[34] max-h-[calc(100dvh-16px)] w-64 max-w-[calc(100vw-16px)] overflow-y-auto rounded-md border border-rule bg-card p-3 text-sm text-ink shadow-xl">
      <form className="space-y-2" onSubmit={saveImage}>
        {imageField === "caption" ? <label className="block">Caption<input name="caption" className={field} maxLength={1000} defaultValue={attrs.caption ?? ""} /></label>
          : <ImageAltFields alt={attrs.alt ?? ""} decorative={!!attrs.decorative} />}
        <Button type="submit">Simpan</Button>
      </form>
    </div> : <MenuPanel label={point.image ? "Menu konteks gambar" : "Menu konteks editor"}
      items={items} point={point} focusOnOpen
      run={(entry) => {
        if (!entry.keepOpen) close();
        entry.run();
      }} />}
  </div>, document.body);
}

function ImageAltFields({ alt, decorative }: { alt: string; decorative: boolean }) {
  const [disabled, setDisabled] = useState(decorative);
  return <>
    <label className="block">Alt text gambar<input name="alt" className={field} defaultValue={alt} readOnly={disabled} maxLength={500} /></label>
    <label className="flex items-center gap-2"><input type="checkbox" name="decorative" checked={disabled}
      onChange={(event) => setDisabled(event.target.checked)} /> Gambar dekoratif</label>
  </>;
}
