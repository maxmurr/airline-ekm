import { type ReactNode } from "react";

type ChunkGridProps = {
  children: ReactNode;
  isEmpty?: boolean;
  emptyState?: ReactNode;
};

export function ChunkGrid({ children, isEmpty, emptyState }: ChunkGridProps) {
  if (isEmpty && emptyState) {
    return (
      <div className="flex flex-1 items-center justify-center">
        {emptyState}
      </div>
    );
  }

  return (
    <div className="scrollbar-thin scrollbar-track-background scrollbar-thumb-muted hover:scrollbar-thumb-muted-foreground flex-1 overflow-y-auto py-8 pt-6">
      <div className="mx-auto grid max-w-7xl gap-4 px-4 sm:grid-cols-2 xl:grid-cols-3">
        {children}
      </div>
    </div>
  );
}
