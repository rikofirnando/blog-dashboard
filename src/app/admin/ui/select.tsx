"use client";

import { Check, ChevronDown, X } from "lucide-react";
import { Command } from "cmdk";
import { useEffect, useRef, useState } from "react";
import { autoUpdate, computePosition, flip, offset, shift, size } from "@floating-ui/dom";
import { useDashboardEnglish } from "../language";
import { Action } from "./controls";

type Option = { value: string; label: string };
export function Select({ id, label, name, options, values, onChange, limit = 1, disabled }: {
  id: string; label: string; name: string; options: Option[]; values: string[]; onChange: (values: string[]) => void;
  limit?: number; disabled?: boolean;
}) {
  const en = useDashboardEnglish();
  const button = useRef<HTMLButtonElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const multiple = limit > 1;
  const selected = options.filter(option => values.includes(option.value));
  useEffect(() => {
    const panel = popup.current, trigger = button.current;
    if (!open || !panel || !trigger) return;
    panel.querySelector("input")?.focus();
    return autoUpdate(trigger, panel, () => {
      void computePosition(trigger, panel, { placement: "bottom-start", strategy: "fixed",
        middleware: [offset(4), flip(), shift({ padding: 8 }), size({ padding: 8, apply({ availableHeight, rects }) {
          panel.style.width = rects.reference.width + "px";
          panel.style.maxHeight = Math.min(320, Math.max(0, availableHeight)) + "px";
        } })],
      }).then(({ x, y }) => Object.assign(panel.style, { left: x + "px", top: y + "px" }));
    });
  }, [open]);
  function choose(value: string) {
    if (multiple) onChange(values.includes(value) ? values.filter(v => v !== value) : [...values, value]);
    else { onChange([value]); popup.current?.hidePopover(); button.current?.focus(); }
  }
  return <div className="grid min-w-0 gap-1">
    <label htmlFor={id}>{label} {multiple && `(${values.length}/${limit})`}</label>
    {!multiple && options.length <= 7 ?
      <select id={id} name={name} disabled={disabled} className="ui-field" value={values[0] ?? ""} onChange={e => choose(e.target.value)}>
        {options.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}
      </select> : <>
        {values.map(value => <input key={value} type="hidden" name={name} disabled={disabled} value={value} />)}
        <button type="button" className="ui-field flex items-center justify-between" id={id} disabled={disabled}
          ref={button} popoverTarget={id + "-list"} aria-expanded={open} data-testid={id + "-button"}>
          <span className="truncate">{!multiple && selected.length ? selected[0].label : en ? "Choose" : "Pilih"}</span><ChevronDown size={16} />
        </button>
        <div popover="auto" id={id + "-list"} ref={popup} className="ui-popup fixed inset-auto m-0 overflow-auto border border-rule bg-card p-2 text-ink"
          onToggle={event => setOpen(event.currentTarget.matches(":popover-open"))}>
          {open && <Command label={label} loop className="dashboard-palette-list !max-h-none !overflow-visible !p-0">
            <Command.Input className="ui-field sticky top-0" placeholder={en ? "Search…" : "Cari…"} />
            <Command.List>
              <Command.Empty>{en ? "No results" : "Tidak ada hasil"}</Command.Empty>
              {options.map(({ value, label: text }) => <Command.Item key={value} value={"option-" + value} keywords={[text]}
                disabled={multiple && values.length >= limit && !values.includes(value)} onSelect={() => choose(value)}>
                {text}{values.includes(value) && <Check size={16} />}</Command.Item>)}
            </Command.List>
          </Command>}
        </div>
        {multiple && <div className="flex flex-wrap gap-1">{selected.map(item =>
          <Action key={item.value} compact variant="secondary" disabled={disabled} onClick={() => choose(item.value)}
            aria-label={(en ? "Remove " : "Hapus ") + item.label}>{item.label}<X /></Action>)}</div>}
      </>}
  </div>;
}
