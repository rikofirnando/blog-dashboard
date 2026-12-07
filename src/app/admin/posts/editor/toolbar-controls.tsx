"use client";

import { autoUpdate, computePosition, flip, offset, shift, size, type Placement } from "@floating-ui/dom";
import { useEffect, useId, useLayoutEffect, useRef, useState, type ComponentPropsWithoutRef, type CSSProperties, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { ToolbarIcon } from "./toolbar-icons";
import { shortcutFor, shortcutName } from "./shortcuts";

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
      aria-keyshortcuts={shortcut ? shortcut.replaceAll("Ctrl", "Control") : undefined}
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
      {shortcut ? shortcutName(label) + " (" + shortcut + ")" : label}
    </div>, document.body)}
  </span>;
}

export type ToolbarOption = { value: string; label: string; preview?: ReactNode; className?: string; style?: CSSProperties };

export function ToolbarPicker({ label, value, options, change, children, active, text, shortcut }:
  { label: string; value: string; options: ToolbarOption[]; change: (value: string) => void;
    children: ReactNode; active?: boolean; text?: boolean; shortcut?: string }) {
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLSpanElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();
  usePosition(open, anchor, panel, "bottom-start", true);

  useLayoutEffect(() => {
    if (!open) return;
    const target = panel.current?.querySelector<HTMLButtonElement>('[aria-selected="true"]') ??
      panel.current?.querySelector<HTMLButtonElement>("button");
    // Position the fixed panel before bringing the active option into view.
    const frame = requestAnimationFrame(() => { target?.focus({ preventScroll: true }); target?.scrollIntoView({ block: "nearest" }); });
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
    <ToolbarControl label={label} anchor={anchor} active={active} text={text} shortcut={shortcut} aria-haspopup="listbox"
      aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(!open)}
      onKeyDown={(event) => {
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          event.preventDefault();
          setOpen(true);
        }
      }}>{children}<ToolbarIcon name="chevron" small /></ToolbarControl>
    {open && createPortal(<div id={id} ref={panel} role="listbox" aria-label={label}
      style={{ visibility: "hidden" }} className="fixed z-40 min-w-40 max-w-[calc(100vw-16px)] overflow-y-auto rounded-md border border-rule bg-card p-1 shadow-xl"
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget) && !anchor.current?.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(event) => {
        const items = [...event.currentTarget.querySelectorAll("button")];
        const index = items.findIndex((item) => item === event.target);
        if (event.key === "Escape") {
          setOpen(false);
          anchor.current?.querySelector("button")?.focus();
        } else if (event.key === "Tab") {
          anchor.current?.querySelector("button")?.focus();
          setOpen(false);
          return;
        } else if (event.key === "ArrowDown") items[(index + 1) % items.length]?.focus();
        else if (event.key === "ArrowUp") items[(index + items.length - 1) % items.length]?.focus();
        else if (event.key === "Home") items[0]?.focus();
        else if (event.key === "End") items.at(-1)?.focus();
        else return;
        event.preventDefault();
      }}>
      {options.map((option) => <button type="button" role="option" aria-selected={value === option.value} tabIndex={-1}
        key={option.value} title={option.label} onMouseDown={(event) => event.preventDefault()} onClick={() => {
          setOpen(false);
          change(option.value);
        }}
        className={"flex w-full min-w-0 items-center gap-2 rounded px-2 py-1.5 text-left text-sm text-ink hover:bg-[var(--color-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus " + (value === option.value ? "bg-paper text-accent" : "")}>
        {option.preview}<span className={"flex-1 " + (option.className ?? "")} style={option.style}>{option.label}</span>
        {value === option.value && <ToolbarIcon name="check" small />}
      </button>)}
    </div>, document.body)}
  </>;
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
      if (content && !content.contains(document.activeElement)) content.focus({ preventScroll: true });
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
