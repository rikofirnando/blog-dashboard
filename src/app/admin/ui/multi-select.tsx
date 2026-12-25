"use client";

import { autoUpdate, computePosition, flip, offset, shift, size } from "@floating-ui/dom";
import { Check, ChevronDown, Hash, Plus, X } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import styles from "./multi-select.module.css";

type Props<T> = {
  label: string;
  values: T[];
  onChange: (values: T[]) => void;
  getLabel: (option: T) => string;
  loadOptions: (query: string, signal: AbortSignal) => Promise<T[]>;
  createOption?: (name: string) => T;
  limit: number;
  maxLength: number;
  disabled?: boolean;
  testId: string;
  messages: {
    placeholder: string; search: string; clear: string; loading: string; empty: string; error: string;
    create: (name: string) => string; remove: (name: string) => string;
  };
};

export function MultiSelect<T>({
  label, values, onChange, getLabel, loadOptions, createOption, limit, maxLength, disabled, testId, messages,
}: Props<T>) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState<boolean>();
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<{ query: string; options: T[]; error?: boolean }>();
  const normalized = query.trim();
  const options = result?.query === normalized ? result.options : [];
  const loading = result?.query !== normalized;
  const failed = !loading && result?.error;
  const atLimit = values.length >= limit;
  const key = (option: T) => getLabel(option).toLowerCase();
  const selected = new Set(values.map(key));
  const exact = options.find(option => key(option) === normalized.toLowerCase());
  const visibleOptions = [...options, ...values.filter(value =>
    key(value).includes(normalized.toLowerCase()) && !options.some(option => key(option) === key(value)))];

  useEffect(() => {
    if (!open || disabled) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      loadOptions(normalized, controller.signal).then(
        options => { if (!controller.signal.aborted) setResult({ query: normalized, options }); },
        () => { if (!controller.signal.aborted) setResult({ query: normalized, options: [], error: true }); },
      );
    }, normalized ? 230 : 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [open, disabled, normalized, loadOptions]);

  const expanded = open === true && !disabled;
  useLayoutEffect(() => {
    const anchor = box.current;
    const panel = popup.current;
    if (!expanded || !panel || !anchor) return;
    panel.showPopover();
    input.current?.focus({ preventScroll: true });
    let active = true;
    const stop = autoUpdate(anchor, panel, () => {
      void computePosition(anchor, panel, {
        strategy: "fixed", placement: "bottom-start",
        middleware: [offset(6), flip({ padding: 8 }), shift({ padding: 8 }), size({
          padding: 8,
          apply({ rects, availableHeight, availableWidth }) {
            panel.style.width = Math.min(rects.reference.width, availableWidth) + "px";
            panel.style.maxHeight = Math.min(300, Math.max(0, availableHeight)) + "px";
          },
        })],
      }).then(({ x, y, placement }) => {
        if (!active) return;
        panel.style.left = x + "px";
        panel.style.top = y + "px";
        panel.dataset.side = placement.split("-")[0];
        panel.dataset.positioned = "";
      });
    });
    function dismiss(event: Event) {
      const target = event.target as Node;
      if (!anchor?.contains(target) && !panel?.contains(target)) setOpen(false);
    }
    document.addEventListener("pointerdown", dismiss, true);
    document.addEventListener("focusin", dismiss);
    return () => {
      document.removeEventListener("pointerdown", dismiss, true);
      document.removeEventListener("focusin", dismiss);
      active = false;
      stop();
      panel.hidePopover();
    };
  }, [expanded]);

  function add(names: string[]) {
    if (!createOption) return;
    const next = [...values];
    const seen = new Set(selected);
    for (const raw of names) {
      const name = raw.trim().slice(0, maxLength).trimEnd();
      if (!name || seen.has(name.toLowerCase()) || next.length >= limit) continue;
      next.push(options.find(option => key(option) === name.toLowerCase()) ?? createOption(name));
      seen.add(name.toLowerCase());
    }
    if (next.length !== values.length) onChange(next);
  }

  function toggle(option: T) {
    if (selected.has(key(option))) onChange(values.filter(value => key(value) !== key(option)));
    else if (!atLimit) {
      if (values.length + 1 === limit) {
        setQuery("");
        input.current?.focus();
      }
      onChange([...values, option]);
    }
  }

  function handleKeys(event: KeyboardEvent<HTMLDivElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Escape" && expanded) {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      trigger.current?.focus({ preventScroll: true });
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    if (!expanded) {
      event.preventDefault();
      setOpen(true);
      return;
    }
    if (!popup.current?.contains(event.target as Node)) return;
    event.preventDefault();
    const rows = [input.current!, ...popup.current.querySelectorAll<HTMLButtonElement>("[data-option]:not(:disabled)")];
    const index = Math.max(0, rows.indexOf(event.target as HTMLInputElement));
    rows[(index + (event.key === "ArrowDown" ? 1 : -1) + rows.length) % rows.length]?.focus();
  }

  function commitQuery() {
    add([normalized]);
    setQuery("");
    input.current?.focus();
  }

  return <div className="grid min-w-0 gap-2" onKeyDown={handleKeys}>
    <label htmlFor={id}>{label} ({values.length}/{limit})</label>
    <div ref={box} data-open={expanded} onClick={() => { if (!disabled) setOpen(!expanded); }}
      className="flex min-h-11 min-w-0 items-start gap-1 rounded-control border border-ui-border-input bg-card p-1.5 transition-colors focus-within:border-accent focus-within:ring-2 focus-within:ring-accent data-[open=true]:border-accent data-[open=true]:ring-2 data-[open=true]:ring-accent">
      {values.length > 0 && <ul className="flex min-w-0 flex-1 flex-wrap gap-1.5">
        {values.map(value => <li key={key(value)}
          className={`${styles.chip} flex min-w-0 max-w-full items-center gap-1 rounded-full border border-transparent bg-slate-800 pl-2.5 text-sm text-white`}>
          <span className="min-w-0 [overflow-wrap:anywhere]">{getLabel(value)}</span>
          <button type="button" disabled={disabled} aria-label={messages.remove(getLabel(value))}
            className="grid size-8 shrink-0 place-items-center rounded-full hover:bg-white/15 focus-visible:outline-white"
            onClick={event => {
              event.stopPropagation();
              trigger.current?.focus({ preventScroll: true });
              onChange(values.filter(option => key(option) !== key(value)));
            }}><X size={15} aria-hidden /></button>
        </li>)}
      </ul>}
      <button ref={trigger} id={id} type="button" disabled={disabled} aria-expanded={expanded} aria-controls={id + "-list"}
        aria-label={messages.placeholder} data-testid={testId + "-trigger"}
        className={`flex min-h-8 items-center justify-between gap-2 rounded px-2 text-muted ${values.length ? "shrink-0" : "w-full"}`}>
        {!values.length && <span>{messages.placeholder}</span>}
        <ChevronDown size={17} aria-hidden className="motion-safe:transition-transform motion-safe:duration-200" style={{ transform: expanded ? "rotate(180deg)" : undefined }} />
      </button>
    </div>
    {open !== undefined && createPortal(<div ref={popup} id={id + "-list"} popover="manual" role="group" aria-label={label}
      data-testid={testId + "-popover"} className={`${styles.popup} fixed inset-auto m-0 flex-col overflow-hidden rounded-panel border border-rule bg-card text-ink shadow-pop font-ui`}>
      <div className="relative shrink-0 border-b border-rule bg-card p-2">
        <input ref={input} type="text" aria-label={messages.search} placeholder={messages.search} value={query}
          data-testid={testId + "-search"} className="ui-field !pr-10" onChange={event => {
            const parts = createOption ? event.target.value.split(",") : [event.target.value];
            const rest = parts.pop() ?? "";
            add(parts);
            setQuery(parts.length ? rest.trimStart().slice(0, maxLength) : rest.slice(0, maxLength));
          }} onKeyDown={event => {
            if (event.nativeEvent.isComposing) return;
            if (event.key === "Enter") {
              event.preventDefault();
              if (createOption && normalized && !atLimit) commitQuery();
            }
            if (event.key === "Backspace" && !query && values.length) {
              event.preventDefault();
              onChange(values.slice(0, -1));
            }
          }} />
        {query && <button type="button" aria-label={messages.clear} className="absolute right-3 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded text-muted hover:bg-ui-surface-2"
          onClick={() => { setQuery(""); input.current?.focus(); }}><X size={15} aria-hidden /></button>}
      </div>
      <div className="min-h-0 overflow-y-auto p-1 [scrollbar-width:thin]">
        {loading && <p role="status" className="px-2 py-2 text-sm text-muted">{messages.loading}</p>}
        {failed && <p role="status" className="px-2 py-2 text-sm text-muted">{messages.error}</p>}
        {!loading && !failed && !visibleOptions.length && <p role="status" className="px-2 py-2 text-sm text-muted">{messages.empty}</p>}
        {visibleOptions.map(option => {
          const checked = selected.has(key(option));
          return <button key={key(option)} type="button" role="checkbox" aria-checked={checked} data-option
            disabled={atLimit && !checked} onClick={() => toggle(option)}
            className="flex min-h-10 w-full items-center gap-2 rounded-control px-2 py-1.5 text-left text-sm hover:bg-ui-surface-2 focus-visible:outline-offset-[-2px] disabled:opacity-50">
            <Hash size={15} aria-hidden className="shrink-0 text-muted" />
            <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{getLabel(option)}</span>
            <span aria-hidden className={`grid size-[18px] shrink-0 place-items-center rounded border ${checked ? "border-transparent bg-ui-nav-active text-white" : "border-ui-border-input"}`}>
              {checked && <Check size={13} strokeWidth={3} />}
            </span>
          </button>;
        })}
        {createOption && normalized && !loading && !exact && !selected.has(normalized.toLowerCase()) && !atLimit &&
          <button type="button" data-option onClick={commitQuery}
            className="flex min-h-10 w-full items-center gap-2 rounded-control px-2 text-left text-sm font-semibold text-accent hover:bg-ui-surface-2">
            <Plus size={15} aria-hidden className="shrink-0" /><span className="min-w-0 [overflow-wrap:anywhere]">{messages.create(normalized)}</span>
          </button>}
      </div>
    </div>, document.body)}
  </div>;
}
