import { TopBar } from "@/components/layouts/TopBar";
import { Skeleton } from "@/components/ui/Skeleton";
import { PaginationSkeleton } from "@/components/viewer/PaginationSkeleton";

export function ChunkViewerSkeleton() {
  return (
    <>
      <TopBar showSidebar={true} title="Chunk Viewer" />
      <div className="border-border bg-background/80 shrink-0 border-b backdrop-blur-sm">
        <div className="mx-auto max-w-7xl px-4 py-3 2xl:px-0">
          <div className="flex max-w-3xl flex-col gap-3">
            <div className="flex flex-col gap-3 lg:flex-row">
              <div className="flex flex-1 flex-col gap-1">
                <Skeleton className="h-4 w-36" />
                <Skeleton className="h-9 w-full rounded-lg" />
              </div>
              <div className="flex flex-1 flex-col gap-1">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-9 w-full rounded-lg" />
              </div>
            </div>
            <Skeleton className="h-9 w-20 rounded-lg" />
          </div>
        </div>
      </div>

      {/* Order By Section */}
      <div className="bg-background/80 shrink-0 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl items-center gap-2 px-4 py-3 pb-1">
          <Skeleton className="mr-2 h-4 w-14" />
          <Skeleton className="h-7 w-16 rounded-md" />
          <Skeleton className="h-7 w-20 rounded-md" />
          <Skeleton className="h-7 w-12 rounded-md" />
        </div>
      </div>

      {/* Stats Section */}
      <div className="border-border bg-background/80 shrink-0 border-b backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-4 text-xs">
            <div className="flex items-center gap-1.5">
              <Skeleton className="h-4 w-8" />
              <Skeleton className="h-4 w-12" />
            </div>
            <span className="text-border">|</span>
            <div className="flex items-center gap-1.5">
              <Skeleton className="h-4 w-6" />
              <Skeleton className="h-4 w-8" />
              <Skeleton className="h-4 w-10" />
            </div>
            <span className="text-border">|</span>
            <div className="flex items-center gap-1.5">
              <Skeleton className="h-4 w-8" />
              <Skeleton className="h-4 w-10" />
            </div>
          </div>
        </div>
      </div>

      {/* Chunk Cards */}
      <div className="flex-1 overflow-y-auto py-8 pt-6">
        <div className="mx-auto grid max-w-7xl gap-4 px-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="border-border bg-card animate-pulse rounded-lg border shadow-sm"
              style={{ animationDelay: `${i * 75}ms` }}
            >
              <div className="border-border bg-muted/30 flex items-center justify-between border-b px-4 py-2">
                <Skeleton className="h-3.5 w-16" />
                <div className="flex items-center gap-2">
                  <Skeleton className="h-4 w-12" />
                  <Skeleton className="h-4 w-14" />
                  <Skeleton className="h-4 w-12" />
                </div>
              </div>
              <div className="space-y-2 px-4 py-3">
                <Skeleton className="h-3 w-full" />
                <Skeleton className="h-3 w-full" />
                <Skeleton className="h-3 w-4/5" />
                <Skeleton className="h-3 w-full" />
                <Skeleton className="h-3 w-3/4" />
                <Skeleton className="h-3 w-full" />
                <Skeleton className="h-3 w-5/6" />
                <Skeleton className="h-3 w-2/3" />
              </div>
            </div>
          ))}
        </div>
      </div>

      <PaginationSkeleton />
    </>
  );
}
