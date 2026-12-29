"use client";

import { SingleSelect } from "@/components/ui/single-select";
import { ArrowDown, ArrowUp, ArrowUpDown, Search, X } from "lucide-react";
import { useEffect, useImperativeHandle, useRef, useState, type ReactNode } from "react";
import { dashboardNumber } from "@/lib/dashboard-format";
import { paginate, pageWindow } from "@/lib/pagination";
import { DataPopup, SelectAll } from "../data-controls";
import { useDashboardEnglish } from "../language";
import { Action, Check } from "./controls";

export function SearchBox({ label, placeholder, initial, onSearch, testId, inputRef, pending }: {
  label: string; placeholder: string; initial?: string; onSearch: (value: string) => void; testId: string;
  inputRef: React.RefObject<HTMLInputElement | null>; pending?: React.RefObject<(() => void) | null>;
}) {
  const en = useDashboardEnglish();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useImperativeHandle(pending, () => () => clearTimeout(timer.current), []);
  const [value, setValue] = useState(initial ?? "");
  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (event.key !== "/" || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.isComposing ||
          document.querySelector('[role="dialog"], [popover]:popover-open') ||
          (event.target instanceof HTMLElement && (event.target.isContentEditable || event.target.closest("input,textarea,select,[role=textbox]")))) return;
      event.preventDefault();
      inputRef.current?.focus();
    }
    function restore() {
      clearTimeout(timer.current);
      setValue(new URLSearchParams(location.search).get("q") ?? "");
    }
    window.addEventListener("popstate", restore);
    document.addEventListener("keydown", shortcut);
    return () => {
      clearTimeout(timer.current);
      window.removeEventListener("popstate", restore);
      document.removeEventListener("keydown", shortcut);
    };
  }, [inputRef]);
  function schedule(text: string) {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => onSearch(text), 300);
  }
  return <div className="relative max-w-sm">
    <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" aria-hidden />
    <input ref={inputRef} type="search" name="q" value={value} placeholder={placeholder} aria-label={label}
      data-testid={testId + "-input"} aria-keyshortcuts="/" maxLength={100} className="ui-field !px-10 [&::-webkit-search-cancel-button]:hidden"
      onCompositionStart={() => clearTimeout(timer.current)} onCompositionEnd={event => schedule(event.currentTarget.value)}
      onKeyDown={event => { if (event.key === "Enter") clearTimeout(timer.current); }}
      onChange={event => {
        setValue(event.target.value);
        if (!(event.nativeEvent as InputEvent).isComposing) schedule(event.target.value);
      }} />
    {value && <button type="button" className="absolute inset-y-0 right-0 grid w-11 place-items-center" data-testid={testId + "-clear-button"}
      title={en ? "Clear search" : "Hapus pencarian"} aria-label={en ? "Clear search" : "Hapus pencarian"} onClick={() => {
        clearTimeout(timer.current); setValue(""); onSearch(""); inputRef.current?.focus();
      }}><X size={16} /></button>}
  </div>;
}

export function FilterChips({ filters, remove, reset }: {
  filters: { id: string; label: string }[]; remove: (id: string) => void; reset: () => void;
}) {
  const en = useDashboardEnglish();
  return filters.length > 0 && <div className="flex flex-wrap gap-2">
    {filters.map(({ id, label }) => <Action key={id} compact variant="secondary" onClick={() => remove(id)}
      aria-label={(en ? "Remove " : "Hapus ") + label}>{label}<X /></Action>)}
    <Action variant="ghost" onClick={reset}>Reset</Action>
  </div>;
}

export function CollectionTable({ children, label, scrollOnMobile, "data-tour": tour }: { children: ReactNode; label: string; scrollOnMobile?: boolean; "data-tour"?: string }) {
  return <div data-tour={tour} data-scroll-table={scrollOnMobile || undefined} className="ui-grid min-w-0 focus-visible:outline-focus max-md:!max-h-none" role="region" aria-label={label} tabIndex={0}>
    <table aria-label={label} role="table" className={`text-sm [overflow-wrap:anywhere] ${scrollOnMobile ? "" : "max-md:[&_thead_th:not(:has(input))]:sr-only max-md:[&_thead_tr:not(:has(input))]:sr-only"}`}>
      {children}
    </table>
  </div>;
}

type Column<T> = { key: string; label: string; render: (row: T) => ReactNode; numeric?: boolean; sortable?: boolean };
type Selection = { ids: string[]; change: (ids: string[]) => void; total?: number; selectAll?: () => void; actions: ReactNode };
export function DataTable<T extends { id: string }>({ columns, rows, sort, onSort, compact, selection, actions, caption }: {
  columns: Column<T>[]; rows: T[]; sort?: { key: string; descending: boolean }; onSort?: (key: string, descending: boolean) => void;
  compact?: boolean; selection?: Selection; actions?: (row: T) => ReactNode; caption: string;
}) {
  const en = useDashboardEnglish();
  const [hidden, hide] = useState<string[]>([]);
  const visible = columns.filter(col => !hidden.includes(col.key));
  const checked = rows.filter(row => selection?.ids.includes(row.id)).length;
  const full = checked > 0 && checked === rows.length;
  const count = selection?.ids.length ?? 0;
  const actionLabel = en ? "Actions" : "Aksi";
  return <div className="space-y-3">
    <DataPopup label={en ? "Columns" : "Kolom"}>{() => <div className="grid">
      {columns.map(col => <Check key={col.key} label={col.label} checked={!hidden.includes(col.key)}
        disabled={visible.length === 1 && visible[0].key === col.key}
        onChange={() => hide(hidden.includes(col.key) ? hidden.filter(k => k !== col.key) : [...hidden, col.key])} />)}
    </div>}</DataPopup>
    <div className="ui-grid" data-compact-rows={compact || undefined}>
      <table><caption className="sr-only">{caption}</caption>
        <thead><tr>
          {selection && <th scope="col"><SelectAll label={en ? "Select this page" : "Pilih halaman ini"} checked={full}
            disabled={!rows.length} partial={!!checked && !full} onChange={() => {
              const ids = new Set(selection.ids);
              for (const row of rows) { if (full) ids.delete(row.id); else ids.add(row.id); }
              selection.change([...ids]);
            }} /></th>}
          {visible.map(col => {
            const active = sort?.key === col.key;
            const Icon = active ? (sort.descending ? ArrowDown : ArrowUp) : ArrowUpDown;
            return <th scope="col" key={col.key} data-numeric={col.numeric || undefined}
              aria-sort={active ? (sort.descending ? "descending" : "ascending") : undefined}>
              {onSort && col.sortable ? <Action compact variant="ghost" onClick={() => onSort(col.key, active && !sort.descending)}>
                {col.label}<Icon /></Action> : col.label}
            </th>;
          })}
          {actions && <th scope="col" className="text-right">{actionLabel}</th>}
        </tr></thead>
        <tbody>{rows.map((row, index) => <tr key={row.id}>
          {selection && <td><input type="checkbox" aria-label={(en ? "Select row " : "Pilih baris ") + (index + 1)}
            checked={selection.ids.includes(row.id)} onChange={event => selection.change(event.target.checked ?
              [...selection.ids, row.id] : selection.ids.filter(id => id !== row.id))} /></td>}
          {visible.map(col => {
            const cell = col.render(row);
            return <td key={col.key} data-label={col.label} data-numeric={col.numeric || undefined}>
              {typeof cell === "string" && cell.length > 70 ? <details><summary className="ui-cell cursor-pointer">{cell}</summary>
                <p className="break-words">{cell}</p></details> : cell}
            </td>;
          })}
          {actions && <td className="text-right">{actions(row)}</td>}
        </tr>)}</tbody>
      </table>
    </div>
    {selection && count > 0 && <div className="ui-bulk">
      <span>{dashboardNumber.format(count)} {en ? "selected" : "terpilih"}</span>
      {full && selection.selectAll && (selection.total ?? 0) > count &&
        <Action variant="secondary" onClick={selection.selectAll}>{en ? "Select all" : "Pilih semua"} {selection.total}</Action>}
      {selection.actions}<Action variant="ghost" onClick={() => selection.change([])}>{en ? "Cancel" : "Batal"}</Action>
    </div>}
  </div>;
}

export function PageControls({ total, page, size, change }: {
  total: number; page: number; size: number; change: (page: number, size: number) => void;
}) {
  const en = useDashboardEnglish();
  const { current, totalPages, start, end } = paginate(total, String(page), size);
  return <nav className="flex flex-wrap items-center gap-1" aria-label={en ? "Pages" : "Halaman"}>
    <span className="mr-auto">{start}–{end} {en ? "of" : "dari"} {dashboardNumber.format(total)}</span>
    <SingleSelect size="sm" className="inline-block min-w-0 max-w-full" aria-label={en ? "Rows per page" : "Baris per halaman"} value={size} onValueChange={nextValue => change(1, +nextValue)}>
      {[25, 50, 100].map(n => <option key={n}>{n}</option>)}
    </SingleSelect>
    {pageWindow(current, totalPages).map(n => typeof n === "number" ?
      <Action key={n} variant={n === current ? "primary" : "ghost"} aria-current={n === current ? "page" : undefined}
        onClick={() => change(n, size)}>{n}</Action> : <span key={n}>…</span>)}
  </nav>;
}
