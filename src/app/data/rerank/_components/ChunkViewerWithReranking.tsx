"use client";

import { use, useMemo } from "react";
import dynamic from "next/dynamic";

import { TopBar } from "@/components/layouts/TopBar";
import { SearchButton } from "@/components/ui/SearchButton";
import { ChunkGrid } from "@/components/viewer/ChunkGrid";
import { EmptyState } from "@/components/viewer/EmptyState";
import { SearchForm } from "@/components/viewer/SearchForm";
import { type ChunksResponse } from "@/lib/types";
import { cn } from "@/lib/utils";

const ChunkCard = dynamic(
  () => import("@/components/viewer/ChunkCard").then((mod) => mod.ChunkCard),
  { ssr: true }
);

const Pagination = dynamic(
  () => import("@/components/viewer/Pagination").then((mod) => mod.Pagination),
  { ssr: true }
);

const StatsBar = dynamic(
  () => import("@/components/viewer/StatsBar").then((mod) => mod.StatsBar),
  { ssr: true }
);

type ChunkViewerWithRerankingProps = {
  chunksPromise: Promise<ChunksResponse>;
  currentKeywords?: string;
  currentSemantic?: string;
  currentRerankCount: number;
};

export function ChunkViewerWithReranking({
  chunksPromise,
  currentKeywords,
  currentSemantic,
  currentRerankCount,
}: ChunkViewerWithRerankingProps) {
  const data = use(chunksPromise);

  const paginationSearchParams = useMemo(() => {
    const params: Record<string, string> = {};
    if (currentKeywords) params.keywords = currentKeywords;
    if (currentSemantic) params.semantic = currentSemantic;
    params.rerankCount = String(currentRerankCount);
    return params;
  }, [currentKeywords, currentSemantic, currentRerankCount]);

  return (
    <>
      <TopBar showSidebar={true} title="Reranker" />
      <SearchForm
        action="/data/rerank"
        currentKeywords={currentKeywords}
        currentSemantic={currentSemantic}
      >
        <div className="flex items-center gap-3">
          <label
            htmlFor="rerank-count"
            className="text-muted-foreground text-xs whitespace-nowrap"
          >
            Rerank top:
          </label>
          <input
            id="rerank-count"
            type="number"
            name="rerankCount"
            min="0"
            max="100"
            defaultValue={currentRerankCount}
            className={cn(
              "border-input bg-card w-20 rounded-md border px-3 py-1.5 text-xs shadow-sm transition-all",
              "placeholder:text-muted-foreground",
              "focus-visible:ring-ring focus-visible:border-transparent focus-visible:ring-2 focus-visible:outline-none",
              "hover:border-ring/50"
            )}
          />
          <span className="text-muted-foreground text-xs whitespace-nowrap">
            chunks
          </span>
          <SearchButton className="ml-auto" />
        </div>
      </SearchForm>

      <StatsBar
        total={data.stats.total}
        avgChars={data.stats.avgChars}
        currentPage={data.stats.currentPage}
        pageCount={data.stats.pageCount}
      />

      <ChunkGrid
        isEmpty={data.chunks.length === 0}
        emptyState={
          <EmptyState hasSearchQuery={!!currentKeywords || !!currentSemantic} />
        }
      >
        {data.chunks.map((chunk) => (
          <ChunkCard
            key={chunk.index}
            index={chunk.index}
            content={chunk.content}
            bm25Score={chunk.bm25Score}
            embeddingScore={chunk.embeddingScore}
            rrfScore={chunk.rrfScore}
            rerankStatus={chunk.rerankStatus}
          />
        ))}
      </ChunkGrid>

      <Pagination
        currentPage={data.stats.currentPage}
        pageCount={data.stats.pageCount}
        basePath="/data/rerank"
        searchParams={paginationSearchParams}
      />
    </>
  );
}
