import type { Route } from "next";
import { type ReactNode } from "react";
import Form from "next/form";
import { BrainIcon, TypeIcon } from "lucide-react";

import { cn } from "@/lib/utils";

type SearchFormProps = {
  action: Route;
  currentKeywords?: string;
  currentSemantic?: string;
  children?: ReactNode;
};

export function SearchForm({
  action,
  currentKeywords,
  currentSemantic,
  children,
}: SearchFormProps) {
  return (
    <div className="border-border bg-background/80 shrink-0 border-b backdrop-blur-sm">
      <div className="mx-auto max-w-7xl px-4 py-3 2xl:px-0">
        <Form action={action} className="flex max-w-3xl flex-col gap-3">
          <div className="flex flex-col gap-3 lg:flex-row">
            <div className="flex flex-1 flex-col gap-1">
              <label className="text-muted-foreground flex items-center gap-1.5 text-xs">
                <BrainIcon className="h-3 w-3 text-pink-600 dark:text-pink-400" />
                Semantic search query
              </label>
              <input
                type="text"
                name="semantic"
                defaultValue={currentSemantic ?? ""}
                placeholder="Enter semantic search query..."
                className={cn(
                  "border-input bg-card w-full rounded-lg border px-3 py-2 text-sm shadow-sm transition-all",
                  "placeholder:text-muted-foreground",
                  "focus-visible:ring-ring focus-visible:border-transparent focus-visible:ring-2 focus-visible:outline-none",
                  "hover:border-ring/50"
                )}
              />
            </div>
            <div className="flex flex-1 flex-col gap-1">
              <label className="text-muted-foreground flex items-center gap-1.5 text-xs">
                <TypeIcon className="h-3 w-3 text-blue-600 dark:text-blue-400" />
                Keywords (BM25)
              </label>
              <input
                type="text"
                name="keywords"
                defaultValue={currentKeywords ?? ""}
                placeholder="Enter keywords separated by spaces..."
                className={cn(
                  "border-input bg-card w-full rounded-lg border px-3 py-2 text-sm shadow-sm transition-all",
                  "placeholder:text-muted-foreground",
                  "focus-visible:ring-ring focus-visible:border-transparent focus-visible:ring-2 focus-visible:outline-none",
                  "hover:border-ring/50"
                )}
              />
            </div>
          </div>
          {children}
        </Form>
      </div>
    </div>
  );
}
