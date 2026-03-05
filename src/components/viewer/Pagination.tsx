import type { Route } from "next";
import Link from "next/link";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";

import {
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  Pagination as PaginationRoot,
} from "@/components/ui/Pagination";
import { cn } from "@/lib/utils";
import { PageJumpInput } from "./PageJumpInput";

type PaginationProps = {
  currentPage: number;
  pageCount: number;
  /** Base path for pagination, e.g., "/viewer" */
  basePath: string;
  /** URL search params to preserve (excluding "page") */
  searchParams?: Record<string, string>;
};

type PageItem = number | "ellipsis-start" | "ellipsis-end";

/**
 * Generates smart page numbers with ellipsis for large page counts
 * Examples:
 * - Page 1 of 500:   [1] 2 3 ... 500
 * - Page 250 of 500: 1 ... 248 249 [250] 251 252 ... 500
 * - Page 500 of 500: 1 ... 498 499 [500]
 */
function generatePageNumbers(
  currentPage: number,
  pageCount: number,
  siblingCount = 1
): PageItem[] {
  const pages: PageItem[] = [];

  if (pageCount <= 1) return [1];

  pages.push(1);

  const rangeStart = Math.max(2, currentPage - siblingCount);
  const rangeEnd = Math.min(pageCount - 1, currentPage + siblingCount);

  if (rangeStart > 2) {
    pages.push("ellipsis-start");
  } else if (rangeStart === 2) {
    pages.push(2);
  }

  for (let i = rangeStart; i <= rangeEnd; i++) {
    if (i !== 1 && i !== pageCount && !pages.includes(i)) {
      pages.push(i);
    }
  }

  if (rangeEnd < pageCount - 1) {
    pages.push("ellipsis-end");
  } else if (rangeEnd === pageCount - 1 && !pages.includes(pageCount - 1)) {
    pages.push(pageCount - 1);
  }

  if (pageCount > 1 && !pages.includes(pageCount)) {
    pages.push(pageCount);
  }

  return pages;
}

function createPageUrl(
  page: number,
  basePath: string,
  searchParams: Record<string, string>
): Route {
  const params = new URLSearchParams(searchParams);
  params.set("page", String(page));
  return `${basePath}?${params.toString()}` as Route;
}

export function Pagination({
  currentPage,
  pageCount,
  basePath,
  searchParams = {},
}: PaginationProps) {
  const pages = generatePageNumbers(currentPage, pageCount);

  if (pageCount <= 1) return null;

  const isFirstPage = currentPage === 1;
  const isLastPage = currentPage === pageCount;

  return (
    <div className="border-border bg-background/80 shrink-0 border-t backdrop-blur-sm">
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-center gap-3 px-4 py-3 sm:flex-row">
        {/* Main pagination nav */}
        <PaginationRoot>
          <PaginationContent>
            {/* Previous button */}
            <PaginationItem>
              <PaginationLink
                asChild
                size="default"
                aria-label="Go to previous page"
                aria-disabled={isFirstPage}
                className={cn(
                  "gap-1 px-2.5 sm:pl-2.5",
                  isFirstPage && "pointer-events-none opacity-50"
                )}
              >
                <Link
                  href={createPageUrl(
                    Math.max(1, currentPage - 1),
                    basePath,
                    searchParams
                  )}
                  prefetch={true}
                  tabIndex={isFirstPage ? -1 : undefined}
                >
                  <ChevronLeftIcon className="size-4" />
                  <span className="hidden sm:block">Previous</span>
                </Link>
              </PaginationLink>
            </PaginationItem>

            {/* Page numbers - hidden on mobile, fixed width to prevent shifting */}
            <div className="hidden w-[280px] items-center justify-center gap-1 sm:flex">
              {pages.map((page, index) => (
                <PaginationItem key={`${page}-${index}`}>
                  {page === "ellipsis-start" || page === "ellipsis-end" ? (
                    <PaginationEllipsis />
                  ) : (
                    <PaginationLink
                      asChild
                      isActive={page === currentPage}
                      size="icon"
                      className="tabular-nums"
                    >
                      <Link
                        href={createPageUrl(page, basePath, searchParams)}
                        prefetch={
                          page === currentPage - 1 || page === currentPage + 1
                        }
                      >
                        {page.toLocaleString()}
                      </Link>
                    </PaginationLink>
                  )}
                </PaginationItem>
              ))}
            </div>

            {/* Mobile: Show current page indicator */}
            <PaginationItem className="sm:hidden">
              <span className="text-muted-foreground px-3 py-2 text-sm tabular-nums">
                {currentPage.toLocaleString()} / {pageCount.toLocaleString()}
              </span>
            </PaginationItem>

            {/* Next button */}
            <PaginationItem>
              <PaginationLink
                asChild
                size="default"
                aria-label="Go to next page"
                aria-disabled={isLastPage}
                className={cn(
                  "gap-1 px-2.5 sm:pr-2.5",
                  isLastPage && "pointer-events-none opacity-50"
                )}
              >
                <Link
                  href={createPageUrl(
                    Math.min(pageCount, currentPage + 1),
                    basePath,
                    searchParams
                  )}
                  prefetch={true}
                  tabIndex={isLastPage ? -1 : undefined}
                >
                  <span className="hidden sm:block">Next</span>
                  <ChevronRightIcon className="size-4" />
                </Link>
              </PaginationLink>
            </PaginationItem>
          </PaginationContent>
        </PaginationRoot>

        {/* Page jump input - hidden on small screens */}
        <div className="border-border hidden items-center border-l pl-3 md:flex">
          <PageJumpInput
            currentPage={currentPage}
            pageCount={pageCount}
            basePath={basePath}
            searchParams={searchParams}
          />
        </div>
      </div>
    </div>
  );
}
