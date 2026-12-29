"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { CircleHelp, Compass, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { useId, useLayoutEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { useDashboardEnglish } from "../language";
import { getDashboardTour, type TourStep } from "./dashboardTours";
import { positionTour, type Box } from "./position";

export function PageTourProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [activePath, setActivePath] = useState<string>();
  const steps = getDashboardTour(pathname);
  const [previousPath, setPreviousPath] = useState(pathname);
  if (previousPath !== pathname) {
    setPreviousPath(pathname);
    setActivePath(undefined);
  }
  const open = activePath === pathname;
  const en = useDashboardEnglish();

  return <Dialog.Root open={open} onOpenChange={next => setActivePath(next ? pathname : undefined)}>
    {children}
    {open && <PageTourOverlay steps={steps} en={en} close={() => setActivePath(undefined)} />}
  </Dialog.Root>;
}

export function PageTourTrigger({ className }: { className: string }) {
  const en = useDashboardEnglish();
  const pathname = usePathname();
  if (!getDashboardTour(pathname).length) return null;
  const label = en ? "Tour this page" : "Tur halaman ini";
  return <span className="group/tour relative inline-flex">
    <Dialog.Trigger asChild>
      <Button type="button" variant="ghost" aria-label={label} data-testid="admin-page-tour-button" className={className}>
        <CircleHelp aria-hidden size={18} />
      </Button>
    </Dialog.Trigger>
    <span role="tooltip" className="pointer-events-none invisible absolute right-0 top-full z-[101] mt-2 whitespace-nowrap rounded-md bg-slate-950 px-2.5 py-1.5 text-xs font-medium text-white shadow-lg group-hover/tour:visible group-focus-within/tour:visible group-has-[[aria-expanded=true]]/tour:!hidden">
      {label}
    </span>
  </span>;
}

function visibleTarget(step: TourStep) {
  return [...document.querySelectorAll<HTMLElement>(step.targetSelector)].find(node =>
    node.getClientRects().length && getComputedStyle(node).visibility === "visible");
}

function viewportBox(): Box {
  const viewport = window.visualViewport;
  return {
    left: viewport?.offsetLeft ?? 0, top: viewport?.offsetTop ?? 0,
    width: viewport?.width ?? window.innerWidth, height: viewport?.height ?? window.innerHeight,
  };
}

type Measurement = { ids: string[]; target?: Box; position: { left: number; top: number } };

function PageTourOverlay({ steps, en, close }: { steps: readonly TourStep[]; en: boolean; close: () => void }) {
  const [panel, setPanel] = useState<HTMLDivElement | null>(null);
  const [requested, select] = useState(0);
  const [measurement, setMeasurement] = useState<Measurement>();
  const mask = useId();
  const ids = measurement?.ids ?? [];
  const requestedId = steps[requested]?.id;
  const active = ids.find(id => steps.findIndex(step => step.id === id) >= requested) ?? ids.at(-1);
  const activeIndex = active ? ids.indexOf(active) : 0;
  const current = steps.find(step => step.id === active);
  const last = activeIndex >= ids.length - 1;
  const lang = en ? 1 : 0;

  useLayoutEffect(() => {
    if (!panel) return;
    let frame = 0;
    let observed: HTMLElement | undefined;
    const resize = new ResizeObserver(schedule);
    resize.observe(panel);
    const workspace = document.querySelector(".dashboard-workspace");
    if (workspace) resize.observe(workspace);

    function measure() {
      if (!panel) return;
      const candidates = steps.flatMap((step, index) => {
        const node = visibleTarget(step);
        return node ? [{ step, index, node }] : [];
      });
      const candidate = candidates.find(item => item.index >= requested) ?? candidates.at(-1);
      const viewport = viewportBox();
      const size = panel.getBoundingClientRect();
      if (candidate?.node !== observed) {
        if (observed) resize.unobserve(observed);
        observed = candidate?.node;
        if (observed) {
          resize.observe(observed);
          const rect = observed.getBoundingClientRect();
          const bottom = viewport.top + viewport.height - (viewport.width < 640 ? size.height + 24 : 12);
          if (rect.top < viewport.top + 12 || rect.bottom > bottom || rect.left < viewport.left || rect.right > viewport.left + viewport.width) {
            const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
            const behavior = reduced ? "instant" : "smooth";
            const sticky = observed.closest(".dashboard-topbar, .dashboard-sidebar, [data-tour='editor-format']");
            if (viewport.width < 640 && !sticky && rect.left >= viewport.left && rect.right <= viewport.left + viewport.width) {
              const available = bottom - viewport.top - 64;
              const inset = Math.max(0, (available - rect.height) / 2);
              window.scrollBy({ top: rect.top - viewport.top - 64 - inset, behavior });
            } else {
              observed.scrollIntoView({ block: "center", inline: "nearest", behavior });
            }
          }
        }
      }

      const rect = observed?.getBoundingClientRect();
      const left = Math.max(viewport.left, (rect?.left ?? 0) - 5);
      const top = Math.max(viewport.top, (rect?.top ?? 0) - 5);
      const right = Math.min(viewport.left + viewport.width, (rect?.right ?? 0) + 5);
      const bottom = Math.min(viewport.top + viewport.height, (rect?.bottom ?? 0) + 5);
      const target = rect && right > left && bottom > top ? { left, top, width: right - left, height: bottom - top } : undefined;
      const next = {
        ids: candidates.map(item => item.step.id),
        target,
        position: positionTour(viewport, size, target, candidate?.step.placement),
      };
      setMeasurement(previous => JSON.stringify(previous) === JSON.stringify(next) ? previous : next);
    }

    function schedule() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    }

    measure();
    const mutations = new MutationObserver(schedule);
    if (workspace) mutations.observe(workspace, { subtree: true, childList: true, attributes: true, attributeFilter: ["hidden", "class", "style", "data-tour"] });
    window.addEventListener("scroll", schedule, true);
    window.addEventListener("resize", schedule);
    window.visualViewport?.addEventListener("resize", schedule);
    window.visualViewport?.addEventListener("scroll", schedule);
    return () => {
      resize.disconnect();
      mutations.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule, true);
      window.removeEventListener("resize", schedule);
      window.visualViewport?.removeEventListener("resize", schedule);
      window.visualViewport?.removeEventListener("scroll", schedule);
    };
  }, [panel, requested, steps]);

  function go(offset: number) {
    const index = activeIndex + offset;
    if (offset > 0 && last) return close();
    if (index < 0) return;
    const next = steps.findIndex(step => step.id === ids[index]);
    if (next >= 0) select(next);
  }

  const stop = en ? "Close guide" : "Tutup panduan";
  return <Dialog.Portal>
    <svg aria-hidden className="fixed inset-0 z-[100] h-full w-full text-slate-950/[.55]">
      <defs><mask id={mask} maskUnits="userSpaceOnUse">
        <rect width="100%" height="100%" fill="white" />
        {measurement?.target && <rect x={measurement.target.left} y={measurement.target.top} width={measurement.target.width}
          height={measurement.target.height} rx="12" fill="black" />}
      </mask></defs>
      <rect width="100%" height="100%" fill="currentColor" mask={`url(#${mask})`} />
      {measurement?.target && <rect x={measurement.target.left} y={measurement.target.top} width={measurement.target.width}
        height={measurement.target.height} rx="12" fill="none" stroke="var(--ui-primary)" strokeWidth="2" />}
    </svg>
    <Dialog.Content ref={setPanel} tabIndex={-1} data-testid="admin-page-tour-dialog" data-page-tour-dialog lang={en ? "en" : "id"}
      className="fixed z-[100] w-[320px] max-w-[calc(100vw-24px)] max-sm:w-[calc(100vw-24px)] max-h-[calc(100dvh-24px)] max-sm:max-h-[44dvh] overflow-y-auto overscroll-contain rounded-2xl border border-rule bg-card p-4 text-ink shadow-2xl outline-none sm:p-5"
      style={measurement ? measurement.position : { opacity: 0 }}
      onOpenAutoFocus={event => {
        event.preventDefault();
        if (event.currentTarget instanceof HTMLElement) event.currentTarget.focus({ preventScroll: true });
      }}
      onInteractOutside={event => event.preventDefault()}
      onKeyDown={event => {
        if (event.altKey || event.metaKey || event.ctrlKey) return;
        if (event.key === "ArrowRight" || (event.key === "Enter" && !(event.target instanceof HTMLButtonElement))) {
          event.preventDefault();
          go(1);
        } else if (event.key === "ArrowLeft") {
          event.preventDefault();
          go(-1);
        }
      }}>
      <div className="mb-3 flex items-center gap-2">
        <span className="grid size-8 place-items-center rounded-lg bg-[var(--color-hover)] text-accent"><Compass size={17} aria-hidden /></span>
        <span className="text-xs font-medium tabular-nums text-muted" aria-live="polite">
          {en ? `Guide · ${activeIndex + 1} of ${ids.length || 1}` : `Panduan · ${activeIndex + 1} dari ${ids.length || 1}`}
        </span>
        <Dialog.Close asChild><Button type="button" variant="ghost" aria-label={stop} className="ml-auto size-9 p-0"><X size={18} aria-hidden /></Button></Dialog.Close>
      </div>
      <div key={active ?? requestedId} aria-live="polite">
        <Dialog.Title className="text-base font-semibold">{current?.title[lang] ?? (en ? "Page guide" : "Panduan halaman")}</Dialog.Title>
        <Dialog.Description className="mt-1 text-sm leading-6 text-muted">
          {current?.description[lang] ?? (en ? "No controls are available in this view yet. Replay the tour after the page loads or after switching views." : "Belum ada kontrol yang bisa disorot di tampilan ini. Putar ulang tur setelah halaman selesai dimuat atau setelah berganti tampilan.")}
        </Dialog.Description>
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
        {!last && <Dialog.Close asChild><Button type="button" variant="ghost" className="mr-auto px-2">{en ? "Skip" : "Lewati"}</Button></Dialog.Close>}
        {activeIndex > 0 && <Button type="button" variant="outline" onClick={() => go(-1)}>{en ? "Back" : "Kembali"}</Button>}
        <Button type="button" onClick={() => go(1)}>{last ? (en ? "Done" : "Selesai") : (en ? "Next" : "Lanjut")}</Button>
      </div>
    </Dialog.Content>
  </Dialog.Portal>;
}
