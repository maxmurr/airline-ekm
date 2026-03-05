import { DownloadIcon, FileTextIcon } from "lucide-react";

import { cn } from "@/lib/utils";

type DocumentDownloadLinkProps = {
  documentId: string;
  downloadUrl: string | null;
  chunkCount: number;
  avgScore: number;
  className?: string;
};

export function DocumentDownloadLink({
  documentId,
  downloadUrl,
  chunkCount,
  avgScore,
  className,
}: DocumentDownloadLinkProps) {
  return (
    <div
      className={cn(
        "bg-muted/30 flex items-center justify-between rounded-md border p-3",
        className
      )}
    >
      <div className="flex items-center gap-3">
        <FileTextIcon className="text-muted-foreground size-4" />
        <div className="space-y-0.5">
          <p className="text-sm font-medium">{documentId}</p>
          <p className="text-muted-foreground text-xs">
            {chunkCount} relevant {chunkCount === 1 ? "passage" : "passages"} •
            Avg score: {avgScore.toFixed(4)}
          </p>
        </div>
      </div>
      {downloadUrl && (
        <a
          href={downloadUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="hover:bg-muted flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors"
          onClick={(e) => e.stopPropagation()}
        >
          <DownloadIcon className="size-3.5" />
          <span>Download</span>
        </a>
      )}
    </div>
  );
}
