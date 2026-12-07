import { Extension, type Editor } from "@tiptap/core";
import { maxIndent, validIndent } from "./appearance";

export function changeTextBlocks(editor: Editor, attributes: Record<string, unknown> | ((attrs: Record<string, unknown>) => Record<string, unknown>),
  focus = true) {
  const chain = editor.chain();
  if (focus) chain.focus();
  return chain.command(({ tr }) => {
    const changed = new Set<number>();
    for (const { $from, $to } of tr.selection.ranges) {
      tr.doc.nodesBetween($from.pos, $to.pos, (node, pos) => {
        if (!["paragraph", "heading"].includes(node.type.name)) return;
        if (changed.has(pos)) return false;
        const next = typeof attributes === "function" ? attributes(node.attrs) : attributes;
        if (Object.entries(next).some(([key, value]) => value !== node.attrs[key])) {
          tr.setNodeMarkup(pos, undefined, { ...node.attrs, ...next });
          changed.add(pos);
        }
        return false;
      });
    }
    return changed.size > 0;
  }).run();
}

export function indentArticle(editor: Editor, amount: 1 | -1, focus = true) {
  const item = editor.isActive("taskItem") ? "taskItem" : editor.isActive("listItem") ? "listItem" : undefined;
  if (item) {
    const chain = editor.chain();
    if (focus) chain.focus();
    return (amount === 1 ? chain.sinkListItem(item) : chain.liftListItem(item)).run();
  }
  return changeTextBlocks(editor, (attrs) => ({ indent: Math.max(0, Math.min(maxIndent, validIndent(attrs.indent) + amount)) }), focus);
}

export function setBullet(editor: Editor, symbol: string) {
  const chain = editor.chain().focus();
  if (!editor.isActive("bulletList")) chain.toggleBulletList();
  chain.updateAttributes("bulletList", { bullet: symbol, listPreset: null }).run();
}

export function setListStyle(editor: Editor, type: "bulletList" | "orderedList" | "taskList", attrs: Record<string, unknown>) {
  const item = type === "taskList" ? "taskItem" : "listItem";
  const chain = editor.chain().focus();
  if (!editor.isActive(type)) chain.toggleList(type, item);
  return chain.command(({ tr }) => {
    const roots = new Set<number>();
    const rootAt = (listPos: number) => {
      const $pos = tr.doc.resolve(listPos);
      for (let depth = $pos.depth - 1; depth > 0 && $pos.node(depth).type.name === type; depth -= 2) {
        listPos = $pos.before(depth);
      }
      return listPos;
    };
    for (const { $from, $to } of tr.selection.ranges) {
      for (let depth = $from.depth; depth > 0; depth--) {
        if ($from.node(depth).type.name === type) {
          roots.add(rootAt($from.before(depth)));
          break;
        }
      }
      if ($from.pos !== $to.pos) tr.doc.nodesBetween($from.pos, $to.pos, (node, pos) => {
        if (node.type.name === type) {
          roots.add(rootAt(pos));
          return false;
        }
      });
    }
    for (const pos of roots) {
      const node = tr.doc.nodeAt(pos)!;
      tr.setNodeMarkup(pos, undefined, { ...node.attrs, ...attrs });
      node.descendants((child, offset) => {
        if (child.type.name === type) {
          const inherited = Object.fromEntries(Object.keys(attrs).map((name) => [name, null]));
          tr.setNodeMarkup(pos + offset + 1, undefined, { ...child.attrs, ...inherited });
        } else if (child.type.name !== item) {
          return false;
        }
      });
    }
    return roots.size > 0;
  }).run();
}

export const ArticleFormattingShortcuts = Extension.create({
  name: "articleFormattingShortcuts",
  priority: 110,
  addKeyboardShortcuts() {
    const editor = this.editor;
    let exitOnTab = false;
    function tab(amount: 1 | -1) {
      if (exitOnTab) {
        exitOnTab = false;
        return false;
      }
      // Tab retains its cell navigation inside tables.
      if (editor.isActive("table") && !editor.isActive("listItem") && !editor.isActive("taskItem")) return false;
      return indentArticle(editor, amount, false);
    }
    return {
      Escape: () => { exitOnTab = true; return false; },
      Tab: () => tab(1),
      "Shift-Tab": () => tab(-1),
      "Ctrl-m": () => indentArticle(editor, 1, false),
      "Ctrl-Shift-m": () => indentArticle(editor, -1, false),
      "Ctrl-Shift-l": () => editor.commands.toggleBulletList(),
    };
  },
});
