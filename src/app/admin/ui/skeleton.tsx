import type { ReactNode } from "react";

export function Skeleton({ className = "" }: { className?: string }) {
  return <div aria-hidden="true" className={`rounded-control bg-slate-200/80 motion-safe:animate-pulse [[data-theme=dark]_&]:bg-slate-700/60 ${className}`} />;
}

export function SkeletonText({ lines = 2 }: { lines?: number }) {
  return <div className="space-y-2">
    {Array.from({ length: lines }, (_, index) => <Skeleton key={index} className={index === lines - 1 ? "h-3 w-3/5" : "h-3 w-full"} />)}
  </div>;
}

export function PageHeaderSkeleton({ action = false }: { action?: boolean }) {
  return <div className="flex flex-wrap items-center justify-between gap-3">
    <div className="flex h-8 items-center gap-2 lg:h-9">
      <Skeleton className="h-7 w-36 sm:w-48" /><Skeleton className="size-8 rounded-full" />
    </div>
    {action && <Skeleton className="h-10 w-32" />}
  </div>;
}

export function SegmentedTabsSkeleton({ count }: { count: number }) {
  return <div className="ui-segmented-track inline-flex max-w-full gap-1 overflow-hidden rounded-xl p-1">
    {Array.from({ length: count }, (_, index) => <Skeleton key={index} className="h-8 w-[4.5rem] shrink-0 sm:w-24" />)}
  </div>;
}

export function ToolbarSkeleton({ count = 3, card = false }: { count?: number; card?: boolean }) {
  return <div className={card ? "grid gap-3 rounded-panel border border-rule bg-card p-4 sm:grid-flow-col sm:auto-cols-fr" : "flex flex-wrap gap-2"}>
    {Array.from({ length: count }, (_, index) => <Skeleton key={index}
      className={card ? "h-10" : index === 0 ? "h-10 min-w-36 flex-1 sm:max-w-sm" : "h-10 w-16 sm:w-24"} />)}
  </div>;
}

export function BulkBarSkeleton() {
  return <div className="ui-bulk ui-collection-bulk flex flex-wrap gap-2">
    <Skeleton className="h-9 w-24" /><Skeleton className="h-9 w-28" /><Skeleton className="ml-auto h-8 w-14 rounded-full" />
  </div>;
}

export function StatCardsSkeleton({ count = 4 }: { count?: number }) {
  const columns = count === 5 ? "sm:grid-cols-3 xl:grid-cols-5" : "xl:grid-cols-4";
  return <div className={`grid grid-cols-2 gap-3 ${columns}`}>
    {Array.from({ length: count }, (_, index) => <div key={index} className="space-y-2 rounded-panel border border-rule bg-card p-4">
      <Skeleton className="h-3 w-3/4" /><Skeleton className="h-6 w-14 max-w-full" />
    </div>)}
  </div>;
}

export function TableSkeleton({ rows = 5, cols = 5, thumbnail = false }: { rows?: number; cols?: number; thumbnail?: boolean }) {
  return <div className="divide-y divide-rule rounded-panel border border-rule bg-card">
    {Array.from({ length: rows + 1 }, (_, row) => <div key={row}
      className={`grid items-center gap-3 px-3 py-3 sm:px-4 ${row === 0 ? "hidden bg-paper md:grid" : "min-h-14"}`}
      style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
      {Array.from({ length: cols }, (_, col) => <Skeleton key={col}
        className={thumbnail && row > 0 && col === 0 ? "aspect-video max-h-14" : `h-3 ${col % 2 ? "w-3/4" : "w-full"}`} />)}
    </div>)}
  </div>;
}

export function MediaGridSkeleton({ articles = false }: { articles?: boolean }) {
  return <div className="grid gap-3 min-[480px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
    {Array.from({ length: 8 }, (_, index) => <div key={index} className="overflow-hidden rounded-panel border border-rule bg-card">
      <Skeleton className={articles ? "aspect-video rounded-none" : "aspect-[4/3] rounded-none"} />
      <div className="p-3"><SkeletonText /></div>
    </div>)}
  </div>;
}

export function NotificationRowsSkeleton({ rows = 5 }: { rows?: number }) {
  return <div className="divide-y divide-rule rounded-panel border border-rule bg-card">
    {Array.from({ length: rows }, (_, index) => <div key={index} className="flex gap-3 p-4">
      <Skeleton className="size-9 shrink-0 rounded-full" />
      <div className="flex-1"><SkeletonText lines={3} /></div>
      <Skeleton className="h-4 w-10" />
    </div>)}
  </div>;
}

export function SplitListDetailSkeleton() {
  return <div className="grid items-start gap-4 lg:grid-cols-12">
    <div className="space-y-2.5 lg:col-span-5">
      {Array.from({ length: 4 }, (_, index) => <div key={index} className="rounded-xl border border-rule bg-card px-4 py-3">
        <SkeletonText lines={3} />
      </div>)}
    </div>
    <div className="hidden space-y-5 rounded-xl border border-rule bg-card p-5 lg:col-span-7 lg:block">
      <Skeleton className="h-5 w-2/5" /><SkeletonText lines={5} /><ToolbarSkeleton count={2} />
    </div>
  </div>;
}

export function FormModalSkeleton({ children }: { children?: ReactNode }) {
  return <div className="space-y-4 rounded-panel border border-rule bg-card p-4 sm:p-5">
    {children ?? <><SkeletonText /><ToolbarSkeleton count={2} /><Skeleton className="h-10 w-28" /></>}
  </div>;
}
