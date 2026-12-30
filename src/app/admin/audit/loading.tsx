import { LoadingRegion } from "../ui/loading-region";
import { PageHeaderSkeleton, Skeleton, TableSkeleton } from "../ui/skeleton";

export default function Loading() {
  return <LoadingRegion testId="audit-data-loading">
    <div className="space-y-4">
      <PageHeaderSkeleton />
      <div className="hidden lg:block"><TableSkeleton cols={5} /></div>
      <div className="space-y-2 lg:hidden">
        <Skeleton className="h-7" />
        {Array.from({ length: 3 }, (_, index) => <div key={index} className="grid grid-cols-2 gap-3 rounded-panel border border-rule bg-card p-4">
          <Skeleton className="h-4 w-20" /><Skeleton className="h-4 w-20" />
          <Skeleton className="col-span-2 h-9 w-3/4" />
          <Skeleton className="h-10 w-24" /><Skeleton className="h-10 w-20 justify-self-end" />
        </div>)}
      </div>
      <div className="flex justify-end gap-2"><Skeleton className="h-10 w-28" /><Skeleton className="h-10 w-28" /></div>
    </div>
  </LoadingRegion>;
}
