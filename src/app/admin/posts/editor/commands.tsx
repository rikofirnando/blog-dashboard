"use client";
import { Extension, type Editor } from "@tiptap/core";
import { NodeSelection, PluginKey } from "@tiptap/pm/state";
import Suggestion, { exitSuggestion, type SuggestionProps } from "@tiptap/suggestion";
import { createPortal } from "react-dom";
import type { ToolbarIconName } from "./toolbar-icons";

export type ToolPanel = "link" | "external-link" | "code" | "embed" | "image" | "video" | "audio" | "pdf"
  | "inlineMath" | "mathBlock" | "footnote" | "editorComment";
type Command = { label: string; run: (editor: Editor, open: (panel: ToolPanel) => void) => void };
type InsertTool = Command & { icon: ToolbarIconName; group: "lists" | "blocks" | "assets"; node?: string };
const insertBlock = (editor: Editor, type: string, attrs?: object, content?: object[]) =>
  editor.chain().focus().insertContent({ type, attrs, content }).run();

export function insertPdf(editor: Editor, attrs: { src: string } | { mediaId: string }) {
  const selection = editor.state.selection;
  const content = { type: "pdfDocument", attrs };
  const chain = editor.chain().focus();
  return selection instanceof NodeSelection ? chain.insertContentAt(selection.to, content).run() : chain.insertContent(content).run();
}

export const callouts = { info: "ℹ️", tip: "💡", warning: "⚠️", danger: "⛔" };

export const insertTools: InsertTool[] = [
  { label: "Bullet list", icon: "bulletList", node: "bulletList", group: "lists", run: (e) => e.chain().focus().toggleBulletList().run() },
  { label: "Numbered list", icon: "orderedList", node: "orderedList", group: "lists", run: (e) => e.chain().focus().toggleOrderedList().run() },
  { label: "Task list", icon: "taskList", node: "taskList", group: "lists", run: (e) => e.chain().focus().toggleTaskList().run() },
  { label: "Kutipan", icon: "quote", node: "blockquote", group: "lists", run: (e) => e.chain().focus().toggleBlockquote().run() },
  { label: "Callout", icon: "callout", node: "callout", group: "blocks", run: (e) => insertBlock(e, "callout", { tone: "info", emoji: callouts.info }, [{ type: "paragraph" }]) },
  { label: "Toggle", icon: "toggle", node: "details", group: "blocks", run: (e) => insertBlock(e, "details", { open: true }, [
    { type: "detailsSummary", content: [{ type: "text", text: "Ringkasan" }] },
    { type: "detailsContent", content: [{ type: "paragraph" }] },
  ]) },
  { label: "Tabel", icon: "table", node: "table", group: "blocks", run: (e) => e.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run() },
  { label: "Blok kode", icon: "codeBlock", node: "codeBlock", group: "blocks", run: (_, open) => open("code") },
  { label: "Divider", icon: "divider", node: "horizontalRule", group: "blocks", run: (e) => e.chain().focus().setHorizontalRule().run() },
  { label: "Jump break", icon: "jumpBreak", node: "jumpBreak", group: "blocks", run: (e) => { if (!hasJump(e)) insertBlock(e, "jumpBreak"); } },
  { label: "Gambar", icon: "image", node: "resizableImage", group: "assets", run: (_, open) => open("image") },
  { label: "Video", icon: "video", node: "localVideo", group: "assets", run: (_, open) => open("video") },
  { label: "Sisipkan Audio", icon: "audio", node: "audioPlayer", group: "assets", run: (_, open) => open("audio") },
  { label: "Sisipkan PDF", icon: "pdf", node: "pdfDocument", group: "assets", run: (_, open) => open("pdf") },
  { label: "Embed", icon: "embed", node: "onlineEmbed", group: "assets", run: (_, open) => open("embed") },
  { label: "Tautan", icon: "link", group: "assets", run: (_, open) => open("link") },
  { label: "Karakter khusus", icon: "symbols", group: "assets", run: (editor) => {
    editor.view.dom.closest("[data-rich-editor]")?.querySelector<HTMLButtonElement>('button[aria-label="Karakter khusus"]')?.click();
  } },
];

const blockCommands: Command[] = [
  { label: "Paragraf", run: (e) => e.chain().focus().setParagraph().run() },
  ...([2, 3, 4, 5, 6] as const).map((level) => ({
    label: "Heading " + (level - 1), run: (e: Editor) => e.chain().focus().setHeading({ level }).run(),
  })),
  ...insertTools,
];

export function hasJump(editor: Editor) {
  let found = false;
  editor.state.doc.descendants((node) => {
    if (node.type.name === "jumpBreak") found = true;
    return !found;
  });
  return found;
}

const key = new PluginKey("article-slash-menu");
export type SlashState = { props: SuggestionProps<Command, Command>; selected: number; rect: DOMRect };

export function slashCommands(open: (panel: ToolPanel) => void, update: (state?: SlashState) => void) {
  return Extension.create({
    name: "articleSlash",
    addProseMirrorPlugins() {
      return [Suggestion<Command, Command>({
        editor: this.editor, pluginKey: key, char: "/", startOfLine: false,
        items: ({ query, editor }) => blockCommands.filter((command) =>
          command.label.toLowerCase().includes(query.toLowerCase()) && (command.label !== "Jump break" || !hasJump(editor))),
        command: ({ editor, range, props }) => {
          editor.chain().focus().deleteRange(range).run();
          props.run(editor, open);
        },
        render: () => {
          let active: SuggestionProps<Command, Command> | undefined;
          let selected = 0;
          function show(props: SuggestionProps<Command, Command>) {
            active = props;
            const rect = props.clientRect?.();
            if (rect && props.items.length) update({ props, selected, rect });
            else update(undefined);
          }
          return {
            onStart: (props) => { selected = 0; show(props); },
            onUpdate: (props) => { selected = 0; show(props); },
            onExit: () => update(undefined),
            onKeyDown: ({ view, event }) => {
              if (event.key === "Escape") { exitSuggestion(view, key); return true; }
              if (!active?.items.length) return false;
              if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                selected = (selected + (event.key === "ArrowDown" ? 1 : -1) + active.items.length) % active.items.length;
                show(active);
                return true;
              }
              if (event.key === "Enter") { active.command(active.items[selected]); return true; }
              return false;
            },
          };
        },
      })];
    },
  });
}

export function SlashMenu({ state }: { state: SlashState }) {
  const left = Math.min(state.rect.left, window.innerWidth - 245);
  const top = Math.min(state.rect.bottom + 6, window.innerHeight - 265);
  return createPortal(<div aria-label="Perintah editor" role="listbox"
    className="fixed z-30 max-h-60 w-56 overflow-y-auto rounded-md border border-rule bg-card p-1 shadow-xl"
    style={{ left: Math.max(left, 8), top: Math.max(top, 8) }}>
    {state.props.items.map((command, index) => <button type="button" role="option" aria-selected={index === state.selected}
      key={command.label} className={`block w-full rounded px-2 py-1.5 text-left text-sm hover:bg-paper ${index === state.selected ? "bg-paper text-accent" : ""}`}
      onMouseDown={(event) => event.preventDefault()} onClick={() => state.props.command(command)}>{command.label}</button>)}
  </div>, document.body);
}
