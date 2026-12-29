"use client";

import { dashboardNumber } from "@/lib/dashboard-format";
import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

type Item = {
  id: string;
  label: ReactNode;
  icon?: LucideIcon;
  count?: number;
  href?: string;
  prefetch?: boolean;
  onSelect?: () => void;
  testId?: string;
};

const easing = "cubic-bezier(0.22, 1, 0.36, 1)";
const tabId = (group: string, value: string) => `${group}-tab-${value || "all"}`;

type TabsProps = {
  group: string; label: string; items: Item[]; value: string; disabled?: boolean; "data-tour"?: string;
};

export function TabIcon({ icon: Icon }: { icon: LucideIcon }) {
  return <Icon size={16} strokeWidth={1.8} className="h-4 w-4 shrink-0" aria-hidden="true" />;
}

export function SegmentedTabs(props: TabsProps) {
  return <AnimatedTabs {...props} segmented />;
}

export function AnimatedTabs({ group, label, items, value, disabled, segmented = false, "data-tour": tour }: TabsProps & { segmented?: boolean }) {
  const track = useRef<HTMLDivElement>(null);
  const indicatorRef = useRef<HTMLSpanElement>(null);
  const [focused, setFocused] = useState<string>();
  const ids = JSON.stringify(items.map(item => item.id));

  useLayoutEffect(() => {
    const strip = track.current;
    const scrollport = strip?.parentElement;
    const indicator = indicatorRef.current;
    if (!strip || !scrollport || !indicator) return;
    const active = strip.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!active) {
      indicator.style.visibility = "hidden";
      indicator.removeAttribute("data-positioned");
      return;
    }

    let firstMeasurement = true;
    const notificationTabs = group === "notifications";
    function measure() {
      if (!strip || !scrollport || !indicator || !active) return;
      const rect = active.getBoundingClientRect();
      if (!rect.width) return;
      indicator.style.transform = `translateX(${notificationTabs ? active.offsetLeft : rect.left - strip.getBoundingClientRect().left}px)`;
      indicator.style.width = `${notificationTabs ? active.offsetWidth : rect.width}px`;
      indicator.style.visibility = "visible";
      if (segmented && firstMeasurement) {
        // Reveal the selected tab on narrow screens without resetting manual scrolling on resize.
        const viewport = scrollport.getBoundingClientRect();
        if (rect.left < viewport.left) scrollport.scrollLeft += rect.left - viewport.left;
        else if (rect.right > viewport.right) scrollport.scrollLeft += rect.right - viewport.right;
        firstMeasurement = false;
      }
      if (segmented && !indicator.hasAttribute("data-positioned")) {
        // Commit the first measurable position before enabling sliding.
        indicator.getBoundingClientRect();
        indicator.setAttribute("data-positioned", "");
      }
    }

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(strip);
    strip.querySelectorAll('[role="tab"]').forEach(node => observer.observe(node));
    return () => observer.disconnect();
  }, [group, ids, segmented, value]);

  function moveFocus(event: KeyboardEvent<HTMLDivElement>) {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    const tabs = [...event.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]:not(:disabled)')];
    const index = tabs.indexOf(event.target as HTMLElement);
    if (index < 0) return;
    event.preventDefault();
    const next = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1
      : (index + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
    tabs[next].focus();
  }

  return <div data-tour={tour} role="tablist" aria-label={label} onKeyDown={moveFocus}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(undefined); }}
    data-testid={segmented ? `${group}-tablist` : undefined}
    className={segmented
      ? "inline-flex w-fit min-w-0 max-w-full align-top overflow-x-auto rounded-xl [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      : "min-w-0 overflow-x-auto border-b border-rule"}>
    <div ref={track} className={segmented
      ? "ui-segmented-track relative isolate inline-flex w-max shrink-0 items-center gap-0.5 rounded-xl p-1"
      : "relative flex min-w-max gap-2"}>
      {items.map(item => {
        const active = value === item.id;
        const props = {
          role: "tab",
          id: tabId(group, item.id),
          "aria-controls": group + "-panel",
          "aria-selected": active,
          "data-testid": item.testId,
          tabIndex: item.id === (focused ?? value) ? 0 : -1,
          onFocus: () => setFocused(item.id),
          className: segmented
            ? "relative z-10 inline-flex min-h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-control px-3 py-1.5 text-sm font-medium text-ui-muted hover:text-ui-text focus-visible:outline-offset-[-2px] aria-selected:font-semibold aria-selected:text-ui-text disabled:opacity-60 max-md:min-h-11 motion-safe:transition-colors motion-safe:duration-150"
            : "inline-flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap px-2 font-semibold hover:text-accent focus-visible:outline-offset-[-2px] aria-selected:text-accent disabled:opacity-60 motion-safe:transition-colors motion-safe:duration-200",
        };
        const content = <>{item.icon && <TabIcon icon={item.icon} />}{item.label}{item.count != null && <span aria-hidden={group === "notifications" && item.count === 0 ? true : undefined}
          data-empty={group === "notifications" ? item.count === 0 : undefined}
          className={`text-xs tabular-nums ${group === "notifications" ? "notification-inline-count" : ""} ${!segmented && active ? "text-accent" : "text-muted"}`}>
          {dashboardNumber.format(item.count)}
        </span>}</>;
        return item.href
          ? <Link key={item.id} {...props} href={item.href} scroll={false} prefetch={item.prefetch}
              aria-current={active ? "page" : undefined} onKeyDown={event => {
                if (event.key === " ") { event.preventDefault(); event.currentTarget.click(); }
              }}>{content}</Link>
          : <button key={item.id} {...props} type="button" disabled={disabled} onClick={item.onSelect}>{content}</button>;
      })}
      <span ref={indicatorRef} aria-hidden="true"
        className={segmented
          ? "ui-segmented-thumb invisible pointer-events-none absolute inset-y-1 left-0 z-0 rounded-control"
          : "invisible pointer-events-none absolute bottom-0 left-0 h-0.5 bg-accent motion-safe:transition-[transform,width] motion-safe:duration-[220ms]"}
        style={{ transitionTimingFunction: easing }} />
    </div>
  </div>;
}

export function TabPanel({ group, value, transitionKey = value, ready = true, busy, children }: {
  group: string; value: string; transitionKey?: string; ready?: boolean; busy?: boolean; children: ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const previous = useRef(transitionKey);

  useLayoutEffect(() => {
    if (!ready || previous.current === transitionKey) return;
    previous.current = transitionKey;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const notificationPanel = group === "notifications";
    const animation = panel.current?.animate([
      { opacity: notificationPanel ? 0 : 0.65, transform: notificationPanel ? "translateY(4px)" : "translateY(6px)" },
      { opacity: 1, transform: "translateY(0)" },
    ], { duration: notificationPanel ? 160 : 220, easing: notificationPanel ? "ease-out" : easing });
    return () => animation?.cancel();
  }, [group, ready, transitionKey]);

  return <div ref={panel} id={group + "-panel"} role="tabpanel" aria-busy={busy} aria-labelledby={tabId(group, value)} tabIndex={0}
    className="min-h-40 min-w-0 space-y-4">{children}</div>;
}
