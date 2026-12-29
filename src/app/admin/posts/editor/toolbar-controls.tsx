"use client";

import { autoUpdate, computePosition, flip, offset, shift, size, type Placement } from "@floating-ui/dom";
import { useEffect, useId, useLayoutEffect, useRef, useState, type ComponentPropsWithoutRef, type CSSProperties, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { SingleSelect } from "@/components/ui/single-select";
import { ariaShortcuts, shortcutFor } from "./shortcuts";

function usePosition(open: boolean, anchor: RefObject<HTMLElement | null>, panel: RefObject<HTMLElement | null>,
  placement: Placement, dropdown = false, bottomOnly = false) {
  useLayoutEffect(() => {
    const trigger = anchor.current;
    const content = panel.current;
    if (!open || !trigger || !content) return;
    let mounted = true;
    const cleanup = autoUpdate(trigger, content, () => {
      void computePosition(trigger, content, { strategy: "fixed", placement, middleware: [
        offset(5), ...(bottomOnly ? [] : [flip({ padding: 8 })]), shift({ padding: 8 }),
        ...(dropdown ? [size({ padding: 8, apply: ({ availableHeight, elements }) => {
          elements.floating.style.maxHeight = Math.max(0, Math.min(320, availableHeight)) + "px";
        } })] : []),
      ] }).then(({ x, y }) => {
        if (mounted) Object.assign(content.style, { left: x + "px", top: y + "px", visibility: "visible" });
      });
    });
    return () => { mounted = false; cleanup(); };
  }, [open, anchor, panel, placement, dropdown, bottomOnly]);
}

type ControlProps = ComponentPropsWithoutRef<typeof Button> & {
  label: string; active?: boolean; text?: boolean; shortcut?: string; anchor?: RefObject<HTMLSpanElement | null>;
};

export function ToolbarControl({ label, active = false, text = false, shortcut = shortcutFor(label), anchor: providedAnchor, children,
  onClick, className = "", variant = "ghost", ...props }: ControlProps) {
  const localAnchor = useRef<HTMLSpanElement>(null);
  const anchor = providedAnchor ?? localAnchor;
  const tip = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const id = useId();
  const [visible, setVisible] = useState(false);
  const shown = visible && props["aria-expanded"] !== true;
  usePosition(shown, anchor, tip, "top");

  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (!shown) return;
    const dismiss = (event: KeyboardEvent) => { if (event.key === "Escape") setVisible(false); };
    document.addEventListener("keydown", dismiss);
    return () => document.removeEventListener("keydown", dismiss);
  }, [shown]);

  function hideTooltip() {
    clearTimeout(timer.current);
    setVisible(false);
  }

  return <span ref={anchor} className="inline-flex shrink-0" onPointerEnter={(event) => {
    if (event.pointerType === "touch") return;
    timer.current = setTimeout(() => setVisible(true), 300);
  }} onPointerLeave={hideTooltip}>
    <Button variant={variant} {...props} data-active={active || undefined} aria-label={label} aria-describedby={shown ? id : undefined}
      aria-keyshortcuts={shortcut ? ariaShortcuts(shortcut) : undefined}
      className={"min-h-8 min-w-8 gap-0.5 border px-1 py-0 text-xs font-medium " +
        (text ? "px-2" : "") + (active && variant === "ghost"
          ? " border-[color-mix(in_srgb,var(--color-accent)_40%,var(--color-rule))] bg-[color-mix(in_srgb,var(--color-accent)_14%,var(--color-card))] text-accent hover:bg-[color-mix(in_srgb,var(--color-accent)_19%,var(--color-card))]"
          : variant === "ghost" || variant === "default" ? " border-transparent" : "") + " " + className}
      onFocus={(event) => { if (event.currentTarget.matches(":focus-visible")) setVisible(true); }}
      onBlur={hideTooltip}
      onMouseDown={(event) => event.preventDefault()}
      onClick={(event) => { hideTooltip(); onClick?.(event); }}>
      {children}
    </Button>
    {shown && createPortal(<div id={id} ref={tip} role="tooltip" style={{ visibility: "hidden" }}
      className="pointer-events-none fixed z-[80] w-max max-w-[calc(100vw-16px)] rounded-md border border-rule bg-card px-2 py-1 text-center text-xs text-ink shadow-md">
      {shortcut ? label + " (" + shortcut + ")" : label}
    </div>, document.body)}
  </span>;
}

export type ToolbarOption = { value: string; label: string; preview?: ReactNode; className?: string; style?: CSSProperties };

export function ToolbarPicker({ label, value, options, change, children, active, shortcut = shortcutFor(label), surface }:
  { label: string; value: string; options: ToolbarOption[]; change: (value: string) => void;
    children: ReactNode; active?: boolean; text?: boolean; shortcut?: string; surface?: boolean }) {
  return <SingleSelect value={value} onValueChange={change} aria-label={label} variant={surface ? "surface" : "solid"}
    size={surface ? "toolbar" : "sm"} data-active={active || undefined} notifyOnReselect
    title={shortcut ? label + " (" + shortcut + ")" : label}
    aria-keyshortcuts={ariaShortcuts(shortcut)}
    className={surface ? "inline-flex min-w-0 max-w-full" : "inline-block min-w-0 max-w-full"} triggerContent={children}
    previews={options.map(option => <span key={option.value} className="flex items-center gap-2">
      {option.preview}<span className={option.className} style={option.style}>{option.label}</span>
    </span>)}>
    {options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
  </SingleSelect>;
}

export function ToolbarPopup({ label, active, trigger, children, compact, bottomOnly }:
  { label: string; active?: boolean; trigger: ReactNode; children: (close: () => void) => ReactNode; compact?: boolean; bottomOnly?: boolean }) {
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLSpanElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();
  usePosition(open, anchor, panel, "bottom-start", true, bottomOnly);

  useLayoutEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => {
      const content = panel.current;
      if (content && !content.contains(document.activeElement)) {
        const first = content.querySelector<HTMLElement>("button:not(:disabled), input:not(:disabled), [tabindex='0']");
        (first ?? content).focus({ preventScroll: true });
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function outside(event: PointerEvent) {
      if (event.target instanceof Node && !panel.current?.contains(event.target) && !anchor.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener("pointerdown", outside, true);
    return () => document.removeEventListener("pointerdown", outside, true);
  }, [open]);

  return <>
    <ToolbarControl label={label} anchor={anchor} active={active || open} aria-haspopup="dialog"
      aria-expanded={open} aria-controls={open ? id : undefined} className={compact ? "min-w-5" : ""}
      onClick={() => setOpen(!open)}>{trigger}</ToolbarControl>
    {open && createPortal(<div id={id} ref={panel} role="dialog" aria-label={label} tabIndex={-1}
      style={{ visibility: "hidden" }} className="fixed z-40 max-w-[calc(100vw-16px)] overflow-y-auto rounded-md border border-rule bg-card p-2 text-ink shadow-xl outline-none"
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget) && !anchor.current?.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        setOpen(false);
        anchor.current?.querySelector("button")?.focus();
      }}>
      {children(() => setOpen(false))}
    </div>, document.body)}
  </>;
}
