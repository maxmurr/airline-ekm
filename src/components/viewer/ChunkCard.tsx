import { BrainIcon, TypeIcon, ZapIcon } from "lucide-react";

import { type RerankStatus } from "@/lib/types";
import { cn } from "@/lib/utils";
import { RerankStatusBadge } from "./RerankStatusBadge";

type OrderBy = "rrf" | "bm25" | "semantic";

type ChunkCardProps = {
  index: number;
  content: string;
  bm25Score: number;
  embeddingScore: number;
  rrfScore: number;
  activeOrder?: OrderBy;
  rerankStatus?: RerankStatus;
};

export function ChunkCard({
  index,
  content,
  bm25Score,
  embeddingScore,
  rrfScore,
  activeOrder,
  rerankStatus,
}: ChunkCardProps) {
  return (
    <div className="border-border bg-card overflow-hidden rounded-lg border shadow-sm">
      <div className="border-border bg-muted/30 flex items-center justify-between border-b px-4 py-2">
        <div className="flex items-center gap-2">
          <span className="text-muted-foreground text-xs font-medium">
            Chunk #{index + 1}
          </span>
          {rerankStatus && <RerankStatusBadge status={rerankStatus} />}
        </div>
        {rrfScore > 0 && (
          <div className="flex items-center gap-2">
            <span
              className={cn(
                "flex items-center font-mono text-xs transition-all",
                activeOrder === "bm25"
                  ? "text-foreground font-medium"
                  : "text-muted-foreground"
              )}
              title="BM25 Score"
            >
              <TypeIcon
                className={cn(
                  "mr-1.5 h-3 w-3 transition-all",
                  activeOrder === "bm25" ? "text-blue-400" : "text-blue-500"
                )}
              />
              {bm25Score.toFixed(1)}
            </span>
            <span
              className={cn(
                "flex items-center font-mono text-xs transition-all",
                activeOrder === "semantic"
                  ? "text-foreground font-medium"
                  : "text-muted-foreground"
              )}
              title="Semantic Score"
            >
              <BrainIcon
                className={cn(
                  "mr-1.5 h-3 w-3 transition-all",
                  activeOrder === "semantic" ? "text-pink-400" : "text-pink-500"
                )}
              />
              {(embeddingScore * 100).toFixed(1)}%
            </span>
            <span
              className={cn(
                "flex items-center font-mono text-xs transition-all",
                activeOrder === "rrf"
                  ? "text-foreground font-medium"
                  : "text-muted-foreground"
              )}
              title="RRF Score"
            >
              <ZapIcon
                className={cn(
                  "mr-1.5 h-3 w-3 transition-all",
                  activeOrder === "rrf" ? "text-yellow-400" : "text-yellow-500"
                )}
              />
              {(rrfScore * 100).toFixed(1)}
            </span>
          </div>
        )}
      </div>
      <div className="overflow-hidden px-4 py-3">
        <p className="text-foreground/90 overflow-wrap-anywhere font-mono text-xs font-extralight wrap-break-word whitespace-pre-wrap">
          {content.trim()}
        </p>
      </div>
    </div>
  );
}
