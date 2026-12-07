"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";

const duration = 3000;
const circumference = 2 * Math.PI * 14;

function Countdown({ deadline }: { deadline: number }) {
  const circle = useRef<SVGCircleElement>(null);
  const [seconds, setSeconds] = useState(duration / 1000);

  useEffect(() => {
    const timeLeft = Math.max(0, deadline - performance.now());
    const start = circumference * (1 - timeLeft / duration);
    const animation = matchMedia("(prefers-reduced-motion: reduce)").matches ? undefined :
      circle.current?.animate([{ strokeDashoffset: start }, { strokeDashoffset: circumference }],
        { duration: timeLeft, fill: "forwards" });
    const timer = window.setInterval(() => setSeconds(Math.max(1, Math.ceil((deadline - performance.now()) / 1000))), 100);
    return () => {
      window.clearInterval(timer);
      animation?.cancel();
    };
  }, [deadline]);

  return <span aria-hidden="true" className="relative grid size-9 shrink-0 place-items-center font-semibold tabular-nums text-accent">
    <svg viewBox="0 0 36 36" className="absolute inset-0 size-full -rotate-90" fill="none" strokeWidth="2.5">
      <circle cx="18" cy="18" r="14" className="stroke-rule" />
      <circle ref={circle} cx="18" cy="18" r="14" className="stroke-accent" strokeLinecap="round"
        strokeDasharray={circumference} strokeDashoffset={0} />
    </svg>
    {seconds}
  </span>;
}

export function useUndoDelete() {
  const [toast, setToast] = useState<{ message: string; deadline: number }>();
  const pending = useRef<{ undo?: () => void; commit: () => void }>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  function queue(message: string, commit: () => void, undo?: () => void) {
    if (pending.current) return;
    setToast({ message, deadline: performance.now() + duration });
    pending.current = { undo, commit };
    timer.current = setTimeout(() => finish(false), duration);
  }

  function finish(cancel: boolean) {
    const notice = pending.current;
    if (!notice) return;
    clearTimeout(timer.current);
    pending.current = null;
    setToast(undefined);
    if (cancel) notice.undo?.();
    else notice.commit();
  }

  return {
    queue,
    waiting: !!toast,
    toast: toast ? <div className="fixed bottom-[max(4.5rem,calc(env(safe-area-inset-bottom)+4rem))] left-1/2 z-[100] flex w-max max-w-[calc(100vw-1.5rem)] -translate-x-1/2 items-center gap-3 rounded-xl border border-rule bg-card px-3 py-2 text-sm text-ink shadow-xl sm:bottom-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-4">
      <Countdown deadline={toast.deadline} />
      <p role="status" className="max-w-prose">{toast.message}</p>
      <Button variant="ghost" className="min-h-8 shrink-0 rounded-full text-accent" onClick={() => finish(true)}>
        <Icon name="undo" />Undo
      </Button>
    </div> : null,
  };
}
