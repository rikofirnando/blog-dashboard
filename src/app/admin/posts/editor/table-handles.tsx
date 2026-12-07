"use client";

import type { Editor } from "@tiptap/core";
import { Selection } from "@tiptap/pm/state";
import { TableMap, addColumn, addRow, findTable } from "@tiptap/pm/tables";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ToolbarControl } from "./toolbar-controls";
import { ToolbarIcon } from "./toolbar-icons";

type Guide = {
  table: HTMLTableElement; axis: "column" | "row"; index: number;
  x: number; y: number; length: number;
};

const hitRadius = 8;

function columnEdges(table: HTMLTableElement) {
  const columns = table.querySelectorAll(":scope > colgroup > col");
  if (columns.length > 1 && columns[0].getBoundingClientRect().width > 0) {
    return Array.from(columns).slice(1).map((col, offset) => ({ index: offset + 1, point: col.getBoundingClientRect().left }));
  }
  let index = 0;
  return Array.from(table.rows[0]?.cells ?? []).slice(0, -1).map((cell) => {
    index += cell.colSpan;
    return { index, point: cell.getBoundingClientRect().right };
  });
}

function nearest(edges: { index: number; point: number }[], position: number) {
  return edges.reduce<typeof edges[number] | undefined>((found, edge) =>
    Math.abs(edge.point - position) <= hitRadius && (!found || Math.abs(edge.point - position) < Math.abs(found.point - position))
      ? edge : found, undefined);
}

function guideAt(table: HTMLTableElement, x: number, y: number, canvas: HTMLElement): Guide | undefined {
  const bounds = table.getBoundingClientRect();
  const area = canvas.getBoundingClientRect();
  if (bounds.top >= area.top - 1 && Math.abs(y - bounds.top) <= hitRadius) {
    const column = nearest(columnEdges(table), x);
    if (column && column.point >= area.left && column.point <= area.right) {
      return { table, axis: "column", index: column.index, x: column.point, y: bounds.top,
        length: Math.min(bounds.bottom, area.bottom) - bounds.top };
    }
  }
  if (bounds.left >= area.left - 1 && Math.abs(x - bounds.left) <= hitRadius) {
    const row = nearest(Array.from(table.rows).slice(1).map((row, index) => ({
      point: row.getBoundingClientRect().top, index: index + 1,
    })), y);
    if (row && row.point >= area.top && row.point <= area.bottom) {
      return { table, axis: "row", index: row.index, x: bounds.left, y: row.point,
        length: Math.min(bounds.right, area.right) - bounds.left };
    }
  }
}

function insertAt(editor: Editor, guide: Guide) {
  const first = guide.table.rows[0]?.cells[0];
  if (!first || !editor.view.dom.contains(first) || !editor.isEditable) return;
  const { state, view } = editor;
  const found = findTable(state.doc.resolve(view.posAtDOM(first, 0)));
  if (!found) return;
  const map = TableMap.get(found.node);
  const column = guide.axis === "column";
  if (guide.index <= 0 || guide.index >= (column ? map.width : map.height)) return;
  const rect = { map, table: found.node, tableStart: found.start, left: 0, top: 0, right: map.width, bottom: map.height };
  const transaction = column ? addColumn(state.tr, rect, guide.index) : addRow(state.tr, rect, guide.index);
  const updated = transaction.doc.nodeAt(found.pos);
  if (updated) {
    const next = TableMap.get(updated);
    const offset = column ? next.map[guide.index] : next.map[guide.index * next.width];
    transaction.setSelection(Selection.near(transaction.doc.resolve(found.start + offset + 1)));
  }
  view.dispatch(transaction.scrollIntoView());
  view.focus();
}

export function TableHandles({ editor, canvas }: { editor: Editor; canvas: HTMLDivElement }) {
  const [guide, setGuide] = useState<Guide>();
  const current = useRef<Guide>(undefined);
  const overlay = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function change(next?: Guide) {
      const previous = current.current;
      if (previous?.table === next?.table && previous?.axis === next?.axis && previous?.index === next?.index &&
        previous?.x === next?.x && previous?.y === next?.y && previous?.length === next?.length) return;
      current.current = next;
      setGuide(next);
    }
    function clear(event?: Event) {
      if (event?.target instanceof Node && overlay.current?.contains(event.target)) return;
      change();
    }
    function move(event: PointerEvent) {
      if (event.pointerType !== "mouse" || !(event.target instanceof Element)) return;
      if (overlay.current?.contains(event.target)) return;
      const { clientX: x, clientY: y } = event;
      if (canvas.contains(event.target)) {
        const table = event.target.closest("table");
        const tables = table ? [table] : editor.view.dom.querySelectorAll("table");
        for (const candidate of tables) {
          const next = guideAt(candidate, x, y, canvas);
          if (next) { change(next); return; }
        }
      }
      const previous = current.current;
      if (previous) {
        const onHandlePath = previous.axis === "column"
          ? Math.abs(x - previous.x) <= hitRadius + 4 && y >= previous.y - 28 && y <= previous.y + hitRadius
          : Math.abs(y - previous.y) <= hitRadius + 4 && x >= previous.x - 28 && x <= previous.x + hitRadius;
        if (onHandlePath) return;
      }
      clear();
    }
    document.addEventListener("pointermove", move);
    document.addEventListener("pointerdown", clear);
    document.addEventListener("scroll", clear, true);
    window.addEventListener("resize", clear);
    window.addEventListener("blur", clear);
    const update = () => clear();
    editor.on("update", update);
    return () => {
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerdown", clear);
      document.removeEventListener("scroll", clear, true);
      window.removeEventListener("resize", clear);
      window.removeEventListener("blur", clear);
      editor.off("update", update);
    };
  }, [canvas, editor]);

  if (!guide) return null;
  const column = guide.axis === "column";
  const left = Math.max(2, (column ? guide.x : guide.x - 13) - 14);
  const top = Math.max(2, (column ? guide.y - 13 : guide.y) - 14);
  return createPortal(<div ref={overlay}>
    <span aria-hidden="true" className="pointer-events-none fixed z-30 bg-accent"
      style={{ left: guide.x - (column ? 1 : 0), top: guide.y - (column ? 0 : 1),
        width: column ? 2 : guide.length, height: column ? guide.length : 2 }} />
    <div className="fixed z-30" style={{ left, top }}>
      <ToolbarControl label={column ? "Sisipkan kolom di sini" : "Sisipkan baris di sini"} variant="default"
        className="size-7 min-h-7 min-w-7 rounded-full shadow-md"
        onClick={() => {
          insertAt(editor, guide);
          current.current = undefined;
          setGuide(undefined);
        }}><ToolbarIcon name="plus" /></ToolbarControl>
    </div>
  </div>, document.body);
}
