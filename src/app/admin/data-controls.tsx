"use client";

import { autoUpdate, computePosition, flip, offset, shift, size } from "@floating-ui/dom";
import { useEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Ellipsis, Trash2, type LucideIcon } from "lucide-react";
import { dashboardNumber } from "@/lib/dashboard-format";
import { useDashboardEnglish } from "./language";
import { useConfirmDelete } from "./confirm-delete";
import { SingleSelect } from "@/components/ui/single-select";
import { Button } from "@/components/ui/button";
import { Icon, type IconName } from "@/components/ui/icon";

const subscribeToPortal = () => () => {};

export function DataPopup({ label, testId, icon, indicator, triggerContent, triggerClass, disabled, tooltip, sheet, alignStart, fitContent, notificationPanel, portal, children }:
  { label: string; testId?: string; icon?: IconName | LucideIcon; indicator?: string; triggerContent?: ReactNode; triggerClass?: string; disabled?: boolean; tooltip?: string; sheet?: boolean;
    alignStart?: boolean; fitContent?: boolean; notificationPanel?: boolean; portal?: boolean; children: (close: () => void) => ReactNode }) {
  const id = useId();
  const trigger = useRef<HTMLSpanElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const portalTarget = useSyncExternalStore(subscribeToPortal, () => portal ? document.body : null, () => null);

  useEffect(() => {
    if (!open || !trigger.current || !panel.current) return;
    const reference = trigger.current;
    const popup = panel.current;
    const padding = fitContent ? 16 : 12;
    return autoUpdate(reference, popup, () => {
      void computePosition(reference, popup, {
        strategy: "fixed", placement: alignStart ? "bottom-start" : "bottom-end",
        middleware: [offset(notificationPanel ? 8 : 6), flip({ padding }), shift({ padding, crossAxis: fitContent || notificationPanel }), size({
          padding, apply({ availableHeight, elements, rects }) {
            elements.floating.style.minWidth = Math.min(rects.reference.width, window.innerWidth - 2 * padding) + "px";
            if (notificationPanel) elements.floating.style.maxHeight = Math.max(0, availableHeight) + "px";
            else if (!fitContent) elements.floating.style.maxHeight = Math.min(320, Math.max(0, availableHeight)) + "px";
          },
        })],
      }).then(({ x, y }) => {
        if (!popup.matches(":popover-open")) return;
        const firstPosition = popup.style.visibility === "hidden";
        Object.assign(popup.style, { left: x + "px", top: y + "px", visibility: "visible" });
        if (firstPosition && !popup.querySelector("form")) {
          popup.querySelector<HTMLElement>("button:enabled, a[href]")?.focus({ preventScroll: true });
        }
      });
    });
  }, [alignStart, fitContent, notificationPanel, open]);

  const content = <div id={id} ref={panel} data-sheet={sheet || undefined} data-fit-content={fitContent || undefined} popover="auto" aria-label={label} role="group"
      onKeyDown={event => {
        if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key) ||
          (event.target instanceof Element && event.target.closest("input, textarea, select, [cmdk-root]"))) return;
        const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>("button:enabled, a[href]"));
        if (!items.length) return;
        event.preventDefault();
        const index = items.findIndex(item => item === document.activeElement);
        const next = event.key === "Home" ? 0 : event.key === "End" ? items.length - 1 :
          (index + (event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
        items[next].focus();
      }}
      onToggle={(event) => {
        const active = event.currentTarget.matches(":popover-open");
        if (!active) {
          event.currentTarget.style.visibility = "hidden";
          event.currentTarget.querySelector("form")?.reset();
        }
        setOpen(active);
      }}
      className={"ui-popup fixed inset-auto left-0 top-0 m-0 rounded-lg border border-rule bg-card text-sm text-ink shadow-xl " +
        (portal ? "w-52 max-w-[calc(100vw-1.5rem)] overflow-auto p-1.5" : notificationPanel ? "w-[360px] max-w-[calc(100vw-24px)] overflow-y-auto overscroll-contain p-0 sm:w-[392px]" : fitContent ? "w-72 max-w-[calc(100vw-2rem)] p-4" : "w-72 max-w-[calc(100vw-1.5rem)] overflow-auto p-3")}
      style={{ visibility: "hidden" }}>
      {children(() => {
        document.getElementById(id)?.hidePopover();
        document.getElementById(id + "-trigger")?.focus({ preventScroll: true });
      })}
    </div>;
  const Glyph = icon;
  return <>
    <span ref={trigger} className="inline-flex"><Button type="button" variant={triggerContent ? "ghost" : "outline"}
      data-testid={testId} id={id + "-trigger"} popoverTarget={id} aria-label={triggerContent ? label : undefined} aria-description={indicator} title={tooltip ?? (triggerContent ? label : undefined)}
      className={triggerClass} disabled={disabled}>
      {triggerContent ?? <>
        {typeof Glyph === "string" ? <Icon name={Glyph} /> : Glyph && <Glyph size={16} aria-hidden="true" />}
        {label}
        {indicator && <span aria-hidden="true" className="size-1.5 rounded-full bg-accent" />}
      </>}
    </Button></span>
    {portal ? portalTarget && createPortal(content, portalTarget) : content}
  </>;
}

export const collectionToolbarButton = "h-10 rounded-lg leading-none";
export const collectionToolbarOutline = collectionToolbarButton + " border-ui-border-input hover:bg-ui-surface-2";

export function SortMenu({ value, options, onChange, disabled }:
  { value: string; options: readonly (readonly [string, string])[]; onChange: (value: string) => void; disabled?: boolean }) {
  const en = useDashboardEnglish();
  return <SingleSelect variant="surface" aria-label={en ? "Sort" : "Urutkan"} disabled={disabled} value={value} notifyOnReselect
    onValueChange={onChange} className="inline-flex min-w-0 max-w-full font-semibold">
    {options.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
  </SingleSelect>;
}

export type DataLayout = "list" | "grid";

export function LayoutSwitch({ value, onChange }: { value: DataLayout; onChange: (value: DataLayout) => void }) {
  return <div role="group" aria-label="Tampilan data" className="inline-flex h-10 items-stretch rounded-full border border-rule bg-paper p-0.5">
    {(["list", "grid"] as const).map((layout) => {
      const label = layout === "list" ? "List layout" : "Grid layout";
      return <Button key={layout} variant="ghost" aria-label={label} title={label} aria-pressed={value === layout}
        className={"min-h-0 gap-1 rounded-full px-2 py-0 " + (value === layout ? "bg-card text-accent shadow-sm" : "text-muted")}
        onClick={() => onChange(layout)}>
        {value === layout && <Icon name="check" small />}<Icon name={layout} />
      </Button>;
    })}
  </div>;
}

export function SelectAll({ checked, partial, disabled, onChange, label = "Select All" }:
  { checked: boolean; partial?: boolean; disabled?: boolean; label?: string; onChange: () => void }) {
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => { if (box.current) box.current.indeterminate = !checked && !!partial; }, [checked, partial]);
  return <input ref={box} type="checkbox" aria-label={label} title={checked ? "Batalkan semua pilihan" : "Pilih semua hasil"}
    className="size-4 accent-accent" checked={checked} disabled={disabled} onChange={onChange} />;
}

export const compactRowActionClass = "h-8 w-8 rounded-lg p-0 disabled:pointer-events-auto disabled:cursor-not-allowed disabled:opacity-40";
export const dangerRowActionClass = "enabled:hover:bg-red-50 enabled:hover:text-red-600 dark:enabled:hover:bg-red-950/40 dark:enabled:hover:text-red-400";

export function RowAction({ icon, label, href, onClick, disabled, newTab, className = "" }:
  { icon: IconName | LucideIcon; label: string; href?: string; onClick?: () => void; disabled?: boolean; newTab?: boolean; className?: string }) {
  const classes = "min-h-8 min-w-8 px-1 " + className;
  const Glyph = icon;
  const glyph = typeof Glyph === "string" ? <Icon name={Glyph} /> : <Glyph size={16} aria-hidden="true" />;
  if (href && !disabled) return <Button asChild variant="ghost" className={classes}>
    <a href={href} target={newTab ? "_blank" : undefined} rel={newTab ? "noopener noreferrer" : undefined}
      aria-label={label} title={label}>{glyph}</a>
  </Button>;
  return <Button variant="ghost" className={classes} aria-label={label} title={label} disabled={disabled} aria-disabled={disabled || undefined} onClick={onClick}>
    {glyph}
  </Button>;
}

export function TableHeading({ icon, children, center, className }: { icon: IconName; children: ReactNode; center?: boolean; className?: string }) {
  return <th scope="col" className={className ?? (center ? "text-center" : "text-left")}>
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap ${center ? "justify-center" : ""}`}>
      <span className="text-muted"><Icon name={icon} small /></span>{children}
    </span>
  </th>;
}

export const coverActionsClass = "absolute right-2 top-2 z-10 rounded-full border border-rule bg-card p-0.5 shadow-sm transition-opacity motion-reduce:transition-none [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:group-focus-within:opacity-100";

export const bulkButtonClass = "h-10 rounded-md leading-none [&_svg]:size-4";
export const bulkDangerButtonClass = bulkButtonClass + " bg-card hover:bg-ui-danger-bg disabled:hover:bg-card disabled:pointer-events-auto disabled:cursor-not-allowed";

export function GridSelectAll({ children }: { children: ReactNode }) {
  const en = useDashboardEnglish();
  return <label className={bulkButtonClass + " inline-flex shrink-0 cursor-pointer items-center gap-2 border border-rule bg-card px-3 py-2 text-sm font-semibold text-ink hover:border-accent has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50"}>
    {children} {en ? "Select All" : "Pilih Semua"}
  </label>;
}

export function BulkActionBar({ children, count, countLabel = "item", countTestId, testId, busy, plain = false, "data-tour": tour }:
  { children: ReactNode; count?: number; countLabel?: string; countTestId?: string; testId?: string; busy?: boolean; plain?: boolean; "data-tour"?: string }) {
  return <div data-tour={tour} className={(plain ? "" : "ui-bulk ui-collection-bulk ") + "flex flex-wrap items-center justify-between gap-3"} data-testid={testId} aria-busy={busy}>
    <div className="flex min-w-0 flex-wrap items-center gap-2">{children}</div>
    {count !== undefined && <span className="ml-auto shrink-0 rounded-full border border-rule bg-card px-3 py-1 text-sm font-medium tabular-nums text-muted"
      data-testid={countTestId}>
      {dashboardNumber.format(count)} {countLabel}
    </span>}
  </div>;
}

export function DeleteActions({ count, disabled, empty, permanent, total, itemLabel = "item", reserveCount = false, showDeleteAll = false, buttonClassName = bulkDangerButtonClass, deleteAllTestId, onSelected, onAll }: {
  count: number; disabled: boolean; empty: boolean; permanent?: boolean; total?: number; itemLabel?: string; reserveCount?: boolean; showDeleteAll?: boolean;
  buttonClassName?: string; deleteAllTestId?: string;
  onSelected: () => void; onAll: () => void;
}) {
  const { confirmDelete, confirmation } = useConfirmDelete();
  const en = useDashboardEnglish();
  const operation = permanent ? (en ? "Permanently delete" : "Hapus permanen") : (en ? "Move to Trash" : "Pindahkan ke Sampah");
  const amount = total === undefined ? (en ? "all items" : "semua item") : dashboardNumber.format(total) + " " + (en ? "item(s)" : itemLabel);
  const label = en ? "Delete selected" : "Hapus terpilih";
  const selectedLabel = count > 0 ? `${label} (${count})` : label;
  function confirmAll() {
    confirmDelete({ description: en ? `${operation} ${amount} across all filtered pages?` :
      `${operation} ${amount} pada hasil filter, termasuk di halaman lain?`, all: true, onConfirm: onAll });
  }

  const selectedButton = <Button variant="destructive" className={showDeleteAll ? buttonClassName : undefined} disabled={disabled || !count} onClick={() => {
      confirmDelete({ description: en ? `${operation} ${count} selected item(s)?` : `${operation} ${count} ${itemLabel} terpilih?`,
        all: permanent && count > 1, onConfirm: onSelected });
    }}>
      {showDeleteAll ? <Trash2 size={16} strokeWidth={1.8} aria-hidden="true" /> : <Icon name="trash" />}
      {reserveCount ? <span className="inline-grid tabular-nums">
        <span className="col-start-1 row-start-1">{selectedLabel}</span>
        <span className="invisible col-start-1 row-start-1" aria-hidden="true">{label} ({Math.max(total ?? 0, count)})</span>
      </span> : selectedLabel}
    </Button>;
  const allDisabled = disabled || empty;
  if (showDeleteAll) return <>
    {confirmation}
    <div className="flex min-w-0 flex-wrap items-center gap-2.5">
      {selectedButton}
      <Button variant="destructive" className={buttonClassName} disabled={allDisabled} aria-disabled={allDisabled}
        data-testid={deleteAllTestId} onClick={confirmAll}>
        <Trash2 size={16} strokeWidth={1.8} aria-hidden="true" />{en ? "Delete all" : "Hapus semua"}
      </Button>
    </div>
  </>;

  return <>
    {confirmation}
    {selectedButton}
    <DataPopup label={en ? "More actions" : "Aksi lainnya"} disabled={allDisabled} triggerContent={<Ellipsis size={16} />}>
      {close => <div className="border-t border-rule pt-2"><Button variant="destructive" onClick={() => {
        close();
        confirmAll();
      }}><Icon name="trash" />{en ? "Delete all" : "Hapus semua"}</Button></div>}
    </DataPopup>
  </>;
}
