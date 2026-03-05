import { Skeleton } from "@/components/ui/Skeleton";

export function PaginationSkeleton() {
  return (
    <div className="border-border bg-background/80 shrink-0 border-t backdrop-blur-sm">
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-center gap-3 px-4 py-3 sm:flex-row">
        {/* Main pagination nav */}
        <nav className="mx-auto flex w-full justify-center">
          <ul className="flex flex-row items-center gap-1">
            {/* Previous button - h-9, icon only on mobile, with text on sm+ */}
            <li>
              <Skeleton className="h-9 w-9 rounded-md sm:w-[106px]" />
            </li>

            {/* Page numbers - hidden on mobile, fixed width to prevent shifting */}
            <div className="hidden w-[280px] items-center justify-center gap-1 sm:flex">
              <li>
                <Skeleton className="size-9 rounded-md" />
              </li>
              <li>
                <Skeleton className="size-9 rounded-md" />
              </li>
              <li>
                <Skeleton className="size-9 rounded-md" />
              </li>
              <li>
                <Skeleton className="size-9 rounded-md" />
              </li>
              <li>
                <Skeleton className="size-9 rounded-md" />
              </li>
              <li>
                <Skeleton className="size-9 rounded-md" />
              </li>
              <li>
                <Skeleton className="size-9 rounded-md" />
              </li>
            </div>

            {/* Mobile: page indicator text */}
            <li className="sm:hidden">
              <Skeleton className="h-9 w-20 rounded-md" />
            </li>

            {/* Next button - h-9, icon only on mobile, with text on sm+ */}
            <li>
              <Skeleton className="h-9 w-9 rounded-md sm:w-[85px]" />
            </li>
          </ul>
        </nav>

        {/* Page jump input - hidden on small screens */}
        <div className="border-border hidden items-center gap-2 border-l pl-3 md:flex">
          <Skeleton className="h-4 w-[34px]" />
          <Skeleton className="h-8 w-16 rounded-md" />
          <Skeleton className="h-4 w-[52px]" />
        </div>
      </div>
    </div>
  );
}
