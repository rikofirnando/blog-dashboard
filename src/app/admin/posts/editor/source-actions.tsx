"use client";

import type { RefObject } from "react";
import { readClipboard, type EditorClipboard } from "./context-clipboard";
import type { SourceMode } from "./source-format";
import { ToolbarControl } from "./toolbar-controls";
import { ToolbarIcon } from "./toolbar-icons";

export type SourceSnapshot = { text: string; from: number; to: number };

export function SourceActions({ mode, fileName, input, editable, canUndo, canRedo, step, replace, memoryRef }:
  { mode: SourceMode; fileName: string; input: RefObject<HTMLTextAreaElement | null>; editable: boolean;
    canUndo: boolean; canRedo: boolean; step: (offset: -1 | 1) => void; replace: (snapshot: SourceSnapshot) => void;
    memoryRef: EditorClipboard }) {
  async function clipboard(action: "copy" | "paste") {
    const target = input.current;
    if (!target) return;
    const { value, selectionStart, selectionEnd } = target;
    if (action === "copy") {
      if (selectionStart === selectionEnd) return;
      memoryRef.current = value.slice(selectionStart, selectionEnd);
      await navigator.clipboard?.writeText?.(memoryRef.current).catch(() => {});
      return;
    }
    const { text: contents } = await readClipboard(memoryRef);
    const text = contents.replace(/\r\n?/g, "\n");
    if (!text || target !== input.current || target.value !== value ||
        target.selectionStart !== selectionStart || target.selectionEnd !== selectionEnd) return;
    replace({ text: value.slice(0, selectionStart) + text + value.slice(selectionEnd),
      from: selectionStart + text.length, to: selectionStart + text.length });
  }

  function download() {
    const extension = mode === "markdown" ? "md" : "html";
    const type = mode === "markdown" ? "text/markdown" : "text/html";
    const url = URL.createObjectURL(new Blob([input.current?.value ?? ""], { type: type + ";charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName + "." + extension;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return <div role="group" aria-label="Toolbar sumber" className="mr-auto flex min-w-0 items-center gap-0.5 overflow-x-auto [scrollbar-width:none]">
    <ToolbarControl label="Undo" disabled={!editable || !canUndo} onClick={() => step(-1)}><ToolbarIcon name="undo" /></ToolbarControl>
    <ToolbarControl label="Redo" disabled={!editable || !canRedo} onClick={() => step(1)}><ToolbarIcon name="redo" /></ToolbarControl>
    <ToolbarControl label="Select All" onClick={() => { input.current?.focus(); input.current?.select(); }}><ToolbarIcon name="selectAll" /></ToolbarControl>
    <ToolbarControl label="Copy" onClick={() => void clipboard("copy")}><ToolbarIcon name="copy" /></ToolbarControl>
    <ToolbarControl label="Paste" disabled={!editable} onClick={() => void clipboard("paste")}><ToolbarIcon name="paste" /></ToolbarControl>
    <ToolbarControl label="Export File" onClick={download}><ToolbarIcon name="download" /></ToolbarControl>
  </div>;
}
