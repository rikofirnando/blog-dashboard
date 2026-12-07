import type { RefObject } from "react";
import type { Editor } from "@tiptap/core";
import { Fragment, Slice } from "@tiptap/pm/model";

export function hasSelectedText(editor: Editor) {
  const { doc, selection } = editor.state;
  return !selection.empty && !!doc.textBetween(selection.from, selection.to, "\n");
}

function pastePlainText(editor: Editor, text: string) {
  const { schema, selection, storedMarks, tr } = editor.state;
  const normalized = text.replace(/\r\n?/g, "\n");
  if (selection.$from.parent.type.spec.code || !normalized.includes("\n")) {
    tr.insertText(normalized);
  } else {
    const marks = storedMarks ?? selection.$from.marks();
    const paragraphs = normalized.split("\n").map((line) => schema.nodes.paragraph.create(null, line ? schema.text(line, marks) : null));
    tr.replaceSelection(new Slice(Fragment.fromArray(paragraphs), 1, 1));
  }
  editor.view.dispatch(tr.scrollIntoView());
}

export type EditorClipboard = RefObject<string>;

export async function readClipboard(memory: EditorClipboard) {
  try { return { text: await navigator.clipboard.readText(), system: true }; }
  catch { return { text: memory.current, system: false }; }
}

export async function runClipboard(editor: Editor, action: "cut" | "copy" | "paste" | "plain", memory: EditorClipboard) {
  const { doc, selection } = editor.state;
  const clipboard = navigator.clipboard;
  const unchanged = () => !editor.isDestroyed && editor.isEditable &&
    editor.state.doc.eq(doc) && editor.state.selection.eq(selection);

  if (action === "copy" || action === "cut") {
    if (!hasSelectedText(editor)) return;
    const { dom, text } = editor.view.serializeForClipboard(selection.content());
    memory.current = text;
    try {
      if (clipboard?.write && typeof ClipboardItem !== "undefined") {
        await clipboard.write([new ClipboardItem({
          "text/plain": new Blob([text], { type: "text/plain" }),
          "text/html": new Blob([dom.innerHTML], { type: "text/html" }),
        })]);
      } else await clipboard?.writeText?.(text);
    } catch {
      await clipboard?.writeText?.(text).catch(() => {});
    }
    if (action === "cut") {
      if (!unchanged()) return "Seleksi berubah. Ulangi Cut pada teks yang ingin dipotong.";
      editor.commands.deleteSelection();
    }
    return;
  }

  const { text, system } = await readClipboard(memory);
  let data: DataTransfer | undefined;
  if (system && action === "paste" && clipboard?.read) {
    try {
      data = new DataTransfer();
      for (const item of await clipboard.read()) {
        for (const type of item.types) {
          if (type === "text/html" || type === "text/plain") {
            data.setData(type, await (await item.getType(type)).text());
          } else if (type.startsWith("image/")) {
            data.items.add(new File([await item.getType(type)], "clipboard." + type.slice(6), { type }));
          }
        }
      }
    } catch { data = undefined; }
  }
  if (!unchanged()) return;
  if (action === "plain") {
    if (text) pastePlainText(editor, text);
    return;
  }
  const event = data ? new ClipboardEvent("paste", { clipboardData: data }) : undefined;
  const html = data?.getData("text/html");
  // The explicit paste API keeps Shift+F10 from carrying a Shift modifier into Paste.
  if (html && !selection.$from.parent.type.spec.code) editor.view.pasteHTML(html, event);
  else if (text || data?.files.length) editor.view.pasteText(text, event);
}
