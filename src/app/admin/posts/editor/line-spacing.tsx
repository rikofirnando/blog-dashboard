"use client";

import { useState } from "react";
import type { Editor } from "@tiptap/react";
import type { Node as ProseNode, ResolvedPos } from "@tiptap/pm/model";
import { Button } from "@/components/ui/button";
import { changeTextBlocks } from "@/editor/format-commands";
import { lineSpacings, validBlockSpacing, validLineSpacing } from "@/editor/spacing";
import { field } from "../../client";
import { ToolbarPopup } from "./toolbar-controls";
import { ToolbarIcon } from "./toolbar-icons";

function isItem(node: ProseNode) {
  return node.type.name === "listItem" || node.type.name === "taskItem";
}

function listItem($pos: ResolvedPos) {
  for (let depth = $pos.depth; depth > 0; depth--) {
    if (isItem($pos.node(depth))) return { node: $pos.node(depth), pos: $pos.before(depth) };
  }
}

function changeItems(editor: Editor, attrs: Record<string, unknown>, focus = true) {
  const chain = editor.chain();
  if (focus) chain.focus();
  return chain.command(({ tr }) => {
    const items = new Set<number>();
    for (const { $from, $to } of tr.selection.ranges) {
      const first = listItem($from);
      const last = listItem($to);
      if (first) items.add(first.pos);
      if (last) items.add(last.pos);
      tr.doc.nodesBetween($from.pos, $to.pos, (node, pos) => {
        if (isItem(node) && pos >= $from.pos) items.add(pos);
      });
    }
    for (const pos of items) {
      const node = tr.doc.nodeAt(pos)!;
      tr.setNodeMarkup(pos, undefined, { ...node.attrs, ...attrs });
    }
    return items.size > 0;
  }).run();
}

export function LineSpacing({ editor, block }: { editor: Editor; block: Record<string, unknown> }) {
  const item = listItem(editor.state.selection.$from)?.node;
  const spacing = item?.attrs ?? block;
  const active = block.lineSpacing != null || spacing.spaceBefore != null || spacing.spaceAfter != null;
  return <ToolbarPopup label="Jarak Baris" active={active} trigger={<><ToolbarIcon name="spacing" /><ToolbarIcon name="chevron" small /></>}>
    {(close) => <Choices editor={editor} block={block} item={item} close={close} />}
  </ToolbarPopup>;
}

function Choices({ editor, block, item, close }: { editor: Editor; block: Record<string, unknown>; item?: ProseNode; close: () => void }) {
  const [custom, setCustom] = useState(false);
  const option = "flex w-full items-center justify-between gap-2 rounded px-2 py-1.5 text-left text-sm hover:bg-[var(--color-hover)]";
  const spacing = item?.attrs ?? block;
  if (custom) return <form className="grid w-60 max-w-full gap-2 text-sm" onSubmit={(event) => {
    event.preventDefault();
    const number = (name: string) => (event.currentTarget.elements.namedItem(name) as HTMLInputElement).valueAsNumber;
    const lineSpacing = validLineSpacing(number("height"));
    const spaceBefore = validBlockSpacing(number("before"));
    const spaceAfter = validBlockSpacing(number("after"));
    if (item) changeItems(editor, { spaceBefore, spaceAfter }, false);
    changeTextBlocks(editor, { lineSpacing, ...(!item && { spaceBefore, spaceAfter }) });
    close();
  }}>
    <label>Jarak baris<input autoFocus className={field} name="height" type="number" min=".5" max="5" step=".01" defaultValue={String(block.lineSpacing ?? "")} /></label>
    <label>Spasi sebelum (px)<input className={field} name="before" type="number" min="0" max="100" step=".01" defaultValue={String(spacing.spaceBefore ?? "")} /></label>
    <label>Spasi sesudah (px)<input className={field} name="after" type="number" min="0" max="100" step=".01" defaultValue={String(spacing.spaceAfter ?? "")} /></label>
    <Button type="submit">Terapkan</Button>
  </form>;

  return <div className="min-w-52">
    {[null, ...lineSpacings].map((ratio) => <button key={ratio ?? "default"} type="button" className={option}
      aria-pressed={(block.lineSpacing ?? null) === ratio} onClick={() => { changeTextBlocks(editor, { lineSpacing: ratio }); close(); }}>
      {ratio === null ? "Jarak default" : ratio.length === 1 ? ratio + ".0" : ratio}
      {(block.lineSpacing ?? null) === ratio && <ToolbarIcon name="check" small />}
    </button>)}
    <div className="mt-1 border-t border-rule pt-1">
      {([["spaceBefore", "Add space before list item"], ["spaceAfter", "Add space after list item"]] as const).map(([key, label]) => {
        const enabled = Number(item?.attrs[key]) > 0;
        return <button key={key} type="button" disabled={!item} aria-pressed={enabled}
          className={option + " disabled:cursor-not-allowed disabled:text-muted"} onClick={() => { changeItems(editor, { [key]: enabled ? null : 8 }); close(); }}>
          {label}{enabled && <ToolbarIcon name="check" small />}
        </button>;
      })}
      <button type="button" className={option} onClick={() => setCustom(true)}>Custom spacing</button>
    </div>
  </div>;
}
