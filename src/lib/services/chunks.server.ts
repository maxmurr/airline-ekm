"use cache";

import type { ChunkWithScores } from "@/lib/types";
import { cacheLife, cacheTag } from "next/cache";

import { CACHE_TAGS } from "@/lib/constants";
import { getAllChunks } from "@/server/data-access/chunks";
import { searchChunks } from "@/server/search";

export type ChunkSearchParams = {
  keywords?: string;
  semantic?: string;
  page: number;
  pageSize: number;
  orderBy?: "rrf" | "bm25" | "semantic";
  rerankCount?: number;
};

export async function getChunks(params: ChunkSearchParams) {
  cacheLife("hours");
  cacheTag(CACHE_TAGS.CHUNKS);

  const {
    keywords,
    semantic,
    page,
    pageSize,
    orderBy = "rrf",
    rerankCount = 30,
  } = params;

  let results: ChunkWithScores[] = [];

  if (keywords || semantic) {
    results = await searchChunks(
      keywords,
      semantic,
      rerankCount,
      pageSize,
      0.3
    );
  } else {
    const { chunks: dbChunks, total } = await getAllChunks({ page, pageSize });

    const responseChunks = dbChunks.map((chunk, idx) => ({
      index: (page - 1) * pageSize + idx,
      content: chunk.content,
      bm25Score: 0,
      embeddingScore: 0,
      rrfScore: 0,
      rerankStatus: "not-passed" as const,
    }));

    return {
      chunks: responseChunks,
      stats: {
        total,
        avgChars:
          responseChunks.length > 0
            ? Math.round(
                responseChunks.reduce((sum, r) => sum + r.content.length, 0) /
                  responseChunks.length
              )
            : 0,
        pageCount: Math.ceil(total / pageSize),
        currentPage: page,
        minScore: 0,
        maxScore: 0,
      },
    };
  }

  // Sort results
  const sortedResults = [...results];
  switch (orderBy) {
    case "bm25":
      sortedResults.sort((a, b) => b.bm25Score - a.bm25Score);
      break;
    case "semantic":
      sortedResults.sort((a, b) => b.embeddingScore - a.embeddingScore);
      break;
    case "rrf":
    default:
      sortedResults.sort((a, b) => b.rrfScore - a.rrfScore);
      break;
  }
  results = sortedResults;

  // Calculate stats
  const totalChunks = results.length;
  const avgChars =
    totalChunks > 0
      ? Math.round(
          results.reduce((sum, r) => sum + r.content.length, 0) / totalChunks
        )
      : 0;
  const pageCount = Math.ceil(totalChunks / pageSize);

  // Paginate
  const startIdx = (page - 1) * pageSize;
  const endIdx = startIdx + pageSize;
  const paginatedResults = results.slice(startIdx, endIdx);

  const pageScores = paginatedResults.map((r) => r.rrfScore);
  const minScore = pageScores.length > 0 ? Math.min(...pageScores) : 0;
  const maxScore = pageScores.length > 0 ? Math.max(...pageScores) : 0;

  const responseChunks = paginatedResults.map((item, idx) => ({
    index: startIdx + idx,
    content: item.content,
    bm25Score: item.bm25Score,
    embeddingScore: item.embeddingScore,
    rrfScore: item.rrfScore,
    rerankStatus: item.rerankStatus,
  }));

  return {
    chunks: responseChunks,
    stats: {
      total: totalChunks,
      avgChars,
      pageCount,
      currentPage: page,
      minScore,
      maxScore,
    },
  };
}
