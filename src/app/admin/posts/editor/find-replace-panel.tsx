"use client";

import type { Node } from "@tiptap/pm/model";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { field } from "../../client";
import { findMatches, type Match } from "./find-replace";
import { ToolbarControl } from "./toolbar-controls";
import { ToolbarIcon } from "./toolbar-icons";

export function FindReplacePanel({ id, content, select, replace, close }:
  { id: string; content: Node | string; select: (match: Match) => void;
    replace: (matches: Match[], text: string) => Node | string; close: () => void }) {
  const [query, setQuery] = useState("");
  const [replacement, setReplacement] = useState("");
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [active, setActive] = useState(-1);
  const matches = useMemo(() => findMatches(content, query, caseSensitive), [content, query, caseSensitive]);
  const total = matches.length;
  const current = Math.min(Math.max(active, 0), total - 1);
  const labelClass = "flex min-w-0 flex-1 basis-36 flex-col gap-1";
  const inputClass = field + " py-1.5 text-ink";
  const buttonClass = "min-h-8 px-2 py-1 text-xs";

  function navigate(direction: -1 | 1) {
    if (!total) return;
    const next = active < 0 ? (direction === 1 ? 0 : total - 1) : (current + direction + total) % total;
    setActive(next);
    select(matches[next]);
  }

  function replaceCurrent() {
    const match = matches[current];
    if (!match) return;
    const updated = replace([match], replacement);
    const next = findMatches(updated, query, caseSensitive)
      .findIndex(({ from }) => from >= match.from + replacement.length);
    setActive(Math.max(0, next));
  }

  return <section id={id} aria-label="Cari & Ganti" data-testid="editor-artikel-cari-panel"
    className="space-y-2 border-b border-rule bg-card px-3 py-2 text-sm text-ink">
    <div className="flex flex-wrap items-end gap-2">
      <label className={labelClass}>Cari
        <input id={id + "-query"} className={inputClass} value={query} onChange={(event) => {
          setQuery(event.target.value);
          setActive(-1);
        }} onKeyDown={(event) => {
          if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
          event.preventDefault();
          navigate(event.shiftKey ? -1 : 1);
        }} />
      </label>
      <label className={labelClass}>Ganti dengan
        <input className={inputClass} value={replacement} onChange={(event) => setReplacement(event.target.value)}
          onKeyDown={(event) => { if (event.key === "Enter" && !event.nativeEvent.isComposing) event.preventDefault(); }} />
      </label>
      <ToolbarControl label="Tutup Cari & Ganti" onClick={close}><ToolbarIcon name="close" /></ToolbarControl>
    </div>
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <label className="flex items-center gap-1.5 text-xs">
        <input type="checkbox" className="accent-[var(--color-accent)]" checked={caseSensitive}
          onChange={(event) => { setCaseSensitive(event.target.checked); setActive(-1); }} />
        Cocokkan huruf besar/kecil
      </label>
      <output aria-live="polite" className="whitespace-nowrap text-xs tabular-nums text-muted">{current + 1} / {total}</output>
      <div className="flex flex-wrap gap-1">
        <Button variant="outline" className={buttonClass} disabled={!total} onClick={() => navigate(-1)}>Sebelumnya</Button>
        <Button variant="outline" className={buttonClass} disabled={!total} onClick={() => navigate(1)}>Berikutnya</Button>
        <Button variant="outline" className={buttonClass} disabled={!total}
          onClick={replaceCurrent}>Ganti</Button>
        <Button variant="outline" className={buttonClass} disabled={!total}
          onClick={() => { replace(matches, replacement); setActive(-1); }}>Ganti semua</Button>
      </div>
    </div>
  </section>;
}
