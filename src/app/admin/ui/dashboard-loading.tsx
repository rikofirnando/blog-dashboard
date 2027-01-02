"use client";

import { usePathname } from "next/navigation";
import { LoadingRegion } from "./loading-region";
import {
  BulkBarSkeleton, FormModalSkeleton, MediaGridSkeleton, NotificationRowsSkeleton, PageHeaderSkeleton,
  SegmentedTabsSkeleton, Skeleton, SkeletonText, SplitListDetailSkeleton, StatCardsSkeleton, TableSkeleton, ToolbarSkeleton,
} from "./skeleton";

type Page = "dashboard" | "stats" | "notifications" | "posts" | "editor" | "media" | "taxonomy" | "downloads"
  | "interviews" | "comments" | "feedback" | "scheduler" | "ads" | "import" | "export" | "settings" | "audit" | "users" | "profile";

function ChartSkeleton({ className = "", height = "h-48" }: { className?: string; height?: string }) {
  return <div className={`space-y-4 rounded-panel border border-rule bg-card p-4 sm:p-5 ${className}`}>
    <Skeleton className="h-5 w-36" /><Skeleton className={height} />
  </div>;
}

function EditorSkeleton() {
  return <>
    <FormModalSkeleton><Skeleton className="h-4 w-16" /><ToolbarSkeleton count={2} />
      <div className="flex flex-wrap gap-2">{Array.from({ length: 5 }, (_, index) => <Skeleton key={index} className="size-9" />)}</div>
    </FormModalSkeleton>
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_21rem]">
      <div className="divide-y divide-rule rounded-panel border border-rule bg-card">
        <div className="flex justify-end gap-2 p-2"><Skeleton className="h-8 w-36" /></div>
        <div className="flex gap-2 p-2"><Skeleton className="h-8 w-44" /><Skeleton className="h-8 w-24" /></div>
        <div className="min-h-80 p-5"><SkeletonText lines={6} /></div>
      </div>
      <FormModalSkeleton><Skeleton className="h-5 w-32" />{Array.from({ length: 5 }, (_, index) =>
        <div key={index} className="space-y-2"><Skeleton className="h-3 w-20" /><Skeleton className="h-10" /></div>)}
      </FormModalSkeleton>
    </div>
  </>;
}

function PageSilhouette({ page, grid }: { page: Page; grid?: boolean }) {
  switch (page) {
    case "dashboard": return <>
      <FormModalSkeleton><Skeleton className="h-8 w-52" /><SkeletonText /><ToolbarSkeleton /></FormModalSkeleton>
      <StatCardsSkeleton count={5} /><StatCardsSkeleton />
      <div className="grid gap-4 md:grid-cols-2"><FormModalSkeleton /><FormModalSkeleton /><ChartSkeleton className="md:col-span-2" /></div>
    </>;
    case "stats": return <>
      <FormModalSkeleton><ToolbarSkeleton count={3} card /><ToolbarSkeleton count={4} /></FormModalSkeleton>
      <StatCardsSkeleton count={4} />
      <div className="grid gap-4 xl:grid-cols-12">
        <ChartSkeleton className="xl:col-span-12" height="h-[220px] sm:h-[300px]" />
        {[8, 4, 12, 8, 4].map((span, index) => <ChartSkeleton key={index}
          className={span === 8 ? "xl:col-span-8" : span === 4 ? "xl:col-span-4" : "xl:col-span-12"}
          height="h-[220px] sm:h-[260px]" />)}
      </div>
      <TableSkeleton cols={7} />
    </>;
    case "notifications": return <><ToolbarSkeleton count={4} /><SegmentedTabsSkeleton count={8} /><NotificationRowsSkeleton /></>;
    case "posts": return <><SegmentedTabsSkeleton count={6} /><ToolbarSkeleton count={5} /><BulkBarSkeleton />
      {grid ? <MediaGridSkeleton articles /> : <TableSkeleton cols={8} />}</>;
    case "editor": return <EditorSkeleton />;
    case "media": return <><SegmentedTabsSkeleton count={7} /><ToolbarSkeleton count={5} /><BulkBarSkeleton /><MediaGridSkeleton /></>;
    case "taxonomy": return <><SegmentedTabsSkeleton count={3} /><ToolbarSkeleton /><BulkBarSkeleton /><TableSkeleton cols={6} /></>;
    case "downloads":
    case "interviews": return <><Skeleton className="h-10 w-36" /><ToolbarSkeleton card count={page === "downloads" ? 3 : 4} /><TableSkeleton cols={6} /></>;
    case "comments": return <><SegmentedTabsSkeleton count={2} /><StatCardsSkeleton /><SegmentedTabsSkeleton count={6} />
      <ToolbarSkeleton /><TableSkeleton cols={9} /></>;
    case "feedback": return <><ToolbarSkeleton card count={3} /><SplitListDetailSkeleton /></>;
    case "scheduler": return <><ToolbarSkeleton count={2} /><SegmentedTabsSkeleton count={4} />
      <div className="grid gap-3 xl:grid-cols-2"><FormModalSkeleton /><FormModalSkeleton /></div></>;
    case "ads": return <><SegmentedTabsSkeleton count={3} /><StatCardsSkeleton /><BulkBarSkeleton /><TableSkeleton cols={8} thumbnail /></>;
    case "import": return <><SegmentedTabsSkeleton count={2} /><FormModalSkeleton>
      <div className="grid min-h-40 place-content-center justify-items-center gap-3 rounded-control border border-dashed border-rule px-4">
        <Skeleton className="size-9" /><Skeleton className="h-4 w-40 max-w-full" /><Skeleton className="h-3 w-28" />
      </div><Skeleton className="h-10 w-36" /></FormModalSkeleton></>;
    case "export": return <><ToolbarSkeleton card count={3} /><FormModalSkeleton /><TableSkeleton cols={7} /></>;
    case "users": return <><StatCardsSkeleton /><SegmentedTabsSkeleton count={3} /><TableSkeleton cols={6} /></>;
    case "settings": return <><FormModalSkeleton /><FormModalSkeleton /><FormModalSkeleton /></>;
    case "profile": return <SplitListDetailSkeleton />;
    case "audit": return <TableSkeleton cols={5} />;
  }
}

export function DashboardLoading({ page, bodyOnly = false, grid }: { page: Page; bodyOnly?: boolean; grid?: boolean }) {
  const pathname = usePathname();
  // The root loading boundary is inherited by the standalone sign-in routes.
  if (!bodyOnly && page === "dashboard" && pathname !== "/admin") return null;
  return <LoadingRegion testId={`${page}-data-loading`}>
    <div className={bodyOnly ? undefined : "space-y-6"}>
      {!bodyOnly && <PageHeaderSkeleton />}
      <div className={page === "dashboard" || page === "stats" ? "space-y-6" : "space-y-4"}><PageSilhouette page={page} grid={grid} /></div>
    </div>
  </LoadingRegion>;
}
