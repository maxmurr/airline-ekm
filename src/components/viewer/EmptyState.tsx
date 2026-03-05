import { SearchXIcon } from "lucide-react";

type EmptyStateProps = {
  hasSearchQuery: boolean;
};

export function EmptyState({ hasSearchQuery }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center gap-3 text-center">
      <SearchXIcon className="text-muted-foreground/50 size-10" />
      <div className="space-y-1">
        <p className="text-muted-foreground text-sm font-medium">
          {hasSearchQuery ? "No results found" : "No chunks available"}
        </p>
        <p className="text-muted-foreground/70 text-xs">
          {hasSearchQuery
            ? "Try adjusting your search terms"
            : "Import documents to get started"}
        </p>
      </div>
    </div>
  );
}
