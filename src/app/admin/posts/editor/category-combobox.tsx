"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { ChevronDown } from "lucide-react";
import { field } from "../../client";
import type { Option } from "./sidebar";

const reset = { id: null, label: "Pilih kategori" };

export function CategoryCombobox({ value, options, onChange }:
  { value: string | null; options: Option[]; onChange: (id: string | null) => void }) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState<string>();
  const [active, setActive] = useState(-1);
  const selected = options.find((option) => option.id === value);
  const filtered = options.filter((option) => option.label.toLowerCase().includes((query ?? "").trim().toLowerCase()));
  const choices = [...filtered, reset];

  function close() {
    setOpen(false);
    setQuery(undefined);
    setActive(-1);
  }

  useEffect(() => {
    if (!open) return;
    function dismiss(event: PointerEvent) {
      if (event.target instanceof Node && !root.current?.contains(event.target)) close();
    }
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [open]);

  function choose(id: string | null) {
    onChange(id);
    close();
  }

  function handleKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Escape" && open) {
      event.preventDefault();
      event.stopPropagation();
      close();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const next = event.key === "ArrowDown"
        ? (active + 1) % choices.length
        : (active <= 0 ? choices.length - 1 : active - 1);
      setOpen(true);
      setActive(next);
    } else if (event.key === "Enter" && open) {
      event.preventDefault();
      if (choices[active]) choose(choices[active].id);
    }
  }

  useEffect(() => {
    if (open && active >= 0) list.current?.children[active]?.scrollIntoView({ block: "nearest" });
  }, [active, open]);

  return <div ref={root} className="relative grid min-w-0 gap-2">
    <label htmlFor={id}>Kategori</label>
    <div className="relative">
      <input id={id} role="combobox" autoComplete="off" aria-autocomplete="list"
        aria-expanded={open} aria-controls={open ? id + "-options" : undefined}
        aria-activedescendant={open && choices[active] ? id + "-" + active : undefined}
        className={field + " pr-9 text-ink placeholder:text-muted"}
        placeholder="Pilih kategori" value={query ?? selected?.label ?? ""}
        data-testid="editor-artikel-kategori-combobox"
        onFocus={(event) => { setOpen(true); event.currentTarget.select(); }}
        onClick={() => setOpen(true)} onBlur={close}
        onChange={(event) => { setQuery(event.target.value); setOpen(true); setActive(-1); }}
        onKeyDown={handleKey} />
      <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
    </div>
    {open && <ul id={id + "-options"} ref={list} role="listbox" aria-label="Kategori"
      className="absolute inset-x-0 top-full z-30 mt-1 max-h-60 overflow-auto rounded-lg border border-rule bg-card p-1 text-ink shadow-lg">
      {choices.map((choice, index) => <li key={choice.id ?? ""} id={id + "-" + index} role="option"
        aria-selected={choice.id === value}
        className={"cursor-pointer break-words rounded-md px-2 py-1.5 hover:bg-[var(--color-hover)] " +
          (index === active ? "bg-[var(--color-hover)] text-accent " : "") + (choice.id === value ? "font-semibold" : "")}
        onMouseDown={(event) => event.preventDefault()} onClick={() => choose(choice.id)}>
        {choice.label}
      </li>)}
    </ul>}
  </div>;
}
