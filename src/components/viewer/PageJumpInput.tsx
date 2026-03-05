"use client";

import type { Route } from "next";
import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";

import { Input } from "@/components/ui/Input";
import { cn } from "@/lib/utils";

type PageJumpInputProps = {
  currentPage: number;
  pageCount: number;
  /** Base path for pagination, e.g., "/viewer" */
  basePath: string;
  /** URL search params to preserve (excluding "page") */
  searchParams?: Record<string, string>;
  className?: string;
};

export function PageJumpInput({
  currentPage,
  pageCount,
  basePath,
  searchParams = {},
  className,
}: PageJumpInputProps) {
  const router = useRouter();
  const [inputValue, setInputValue] = useState<string | null>(null);
  const [isInvalid, setIsInvalid] = useState(false);

  const displayValue = inputValue ?? String(currentPage);

  const createPageUrl = useCallback(
    (page: number): Route => {
      const params = new URLSearchParams(searchParams);
      params.set("page", String(page));
      return `${basePath}?${params.toString()}` as Route;
    },
    [basePath, searchParams]
  );

  const handleSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      const page = parseInt(displayValue, 10);

      if (isNaN(page) || page < 1 || page > pageCount) {
        setIsInvalid(true);
        return;
      }

      if (page === currentPage) {
        setInputValue(null);
        return;
      }

      setIsInvalid(false);
      setInputValue(null);
      router.push(createPageUrl(page));
    },
    [displayValue, pageCount, currentPage, createPageUrl, router]
  );

  const handleChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setInputValue(e.target.value);
    setIsInvalid(false);
  }, []);

  const handleBlur = useCallback(() => {
    const page = parseInt(displayValue, 10);
    if (isNaN(page) || page < 1 || page > pageCount) {
      setInputValue(null);
      setIsInvalid(false);
    }
  }, [displayValue, pageCount]);

  return (
    <form
      onSubmit={handleSubmit}
      className={cn("flex items-center gap-2", className)}
    >
      <span className="text-muted-foreground text-xs whitespace-nowrap">
        Go to
      </span>
      <Input
        type="number"
        min={1}
        max={pageCount}
        value={displayValue}
        onChange={handleChange}
        onBlur={handleBlur}
        aria-label="Page number"
        aria-invalid={isInvalid}
        className={cn(
          "h-8 w-16 [appearance:textfield] text-center text-sm [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none",
          isInvalid && "border-destructive focus-visible:ring-destructive/20"
        )}
      />
      <span className="text-muted-foreground text-xs whitespace-nowrap">
        of {pageCount.toLocaleString()}
      </span>
    </form>
  );
}
