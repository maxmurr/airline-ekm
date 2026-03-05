"use client";

import type { Route } from "next";
import { use, useMemo } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { BrainIcon, TypeIcon, ZapIcon } from "lucide-react";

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

type OrderBy = "rrf" | "bm25" | "semantic";

type ChunkViewerProps = {
  chunksPromise: Promise<ChunksResponse>;
  currentKeywords?: string;
  currentSemantic?: string;
  currentOrderBy: OrderBy;
};

export function ChunkViewer({
  chunksPromise,
  currentKeywords,
  currentSemantic,
  currentOrderBy,
}: ChunkViewerProps) {
  const data = use(chunksPromise);

  const paginationSearchParams = useMemo(() => {
    const params: Record<string, string> = {};
    if (currentKeywords) params.keywords = currentKeywords;
    if (currentSemantic) params.semantic = currentSemantic;
    params.orderBy = currentOrderBy;
    return params;
  }, [currentKeywords, currentSemantic, currentOrderBy]);

  const createOrderUrl = (orderBy: OrderBy) => {
    const params = new URLSearchParams();
    if (currentKeywords) params.set("keywords", currentKeywords);
    if (currentSemantic) params.set("semantic", currentSemantic);
    params.set("orderBy", orderBy);
    params.set("page", "1");
    return `/data/chunk?${params.toString()}` as Route;
  };

  return (
    <>
      <TopBar showSidebar={true} title="Chunk Viewer" />
      <SearchForm
        action="/data/chunk"
        currentKeywords={currentKeywords}
        currentSemantic={currentSemantic}
      >
        <input type="hidden" name="orderBy" value={currentOrderBy} />
        <SearchButton className="self-start" />
      </SearchForm>

      <div className="bg-background/80 shrink-0 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl items-center gap-2 px-4 py-3 pb-1">
          <span className="text-muted-foreground mr-2 text-xs">Order by:</span>
          <Link
            href={createOrderUrl("bm25")}
            className={cn(
              "flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-all",
              currentOrderBy === "bm25"
                ? "border-blue-500/50 bg-blue-500/10 text-blue-600 dark:bg-blue-500/20 dark:text-blue-300"
                : "bg-card border-border text-muted-foreground hover:bg-accent hover:text-accent-foreground"
            )}
          >
            <TypeIcon className="h-3 w-3" />
            BM25
          </Link>
          <Link
            href={createOrderUrl("semantic")}
            className={cn(
              "flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-all",
              currentOrderBy === "semantic"
                ? "border-pink-500/50 bg-pink-500/10 text-pink-600 dark:bg-pink-500/20 dark:text-pink-300"
                : "bg-card border-border text-muted-foreground hover:bg-accent hover:text-accent-foreground"
            )}
          >
            <BrainIcon className="h-3 w-3" />
            Semantic
          </Link>
          <Link
            href={createOrderUrl("rrf")}
            className={cn(
              "flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-all",
              currentOrderBy === "rrf"
                ? "border-yellow-500/50 bg-yellow-500/10 text-yellow-600 dark:bg-yellow-500/20 dark:text-yellow-300"
                : "bg-card border-border text-muted-foreground hover:bg-accent hover:text-accent-foreground"
            )}
          >
            <ZapIcon className="h-3 w-3" />
            RRF
          </Link>
        </div>
      </div>

      <StatsBar
        total={data.stats.total}
        avgChars={data.stats.avgChars}
        currentPage={data.stats.currentPage}
        pageCount={data.stats.pageCount}
        minScore={data.stats.minScore}
        maxScore={data.stats.maxScore}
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
            activeOrder={currentOrderBy}
          />
        ))}
      </ChunkGrid>

      <Pagination
        currentPage={data.stats.currentPage}
        pageCount={data.stats.pageCount}
        basePath="/data/chunk"
        searchParams={paginationSearchParams}
      />
    </>
  );
}
