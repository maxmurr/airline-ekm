import type { ChunkWithScores, RerankStatus } from "@/lib/types";

import { CACHE_TAGS, SEARCH } from "@/lib/constants";
import { cacheLife, cacheTag } from "@/lib/next-cache";
import { checkRerankerHealth, rerank } from "@/server/ai";
import { logger } from "@/server/logger";
import { searchViaBM25 } from "./bm25";
import { searchViaEmbeddings } from "./embeddings";

type RRFRanking = {
  chunk: string;
  score: number;
};

function reciprocalRankFusion(rankings: RRFRanking[][]): RRFRanking[] {
  const rrfScores = new Map<string, number>();
  const chunkMap = new Map<string, RRFRanking>();

  rankings.forEach((ranking) => {
    ranking.forEach((doc, rank) => {
      const currentScore = rrfScores.get(doc.chunk) ?? 0;
      const contribution = 1 / (SEARCH.RRF_K + rank);
      rrfScores.set(doc.chunk, currentScore + contribution);
      chunkMap.set(doc.chunk, doc);
    });
  });

  return Array.from(rrfScores.entries())
    .sort(([, scoreA], [, scoreB]) => scoreB - scoreA)
    .map(([chunkContent]) => {
      const doc = chunkMap.get(chunkContent)!;
      return {
        chunk: doc.chunk,
        score: rrfScores.get(chunkContent)!,
      };
    });
}

export async function searchChunks(
  keywordsForBM25: string | undefined,
  embeddingsQuery: string | undefined,
  rerankCount: number | undefined,
  limit: number = SEARCH.RESULT_LIMIT,
  minSimilarity: number = SEARCH.MIN_SIMILARITY_HYBRID
): Promise<ChunkWithScores[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(CACHE_TAGS.SEARCH);

  const [bm25Results, embeddingResults] = await Promise.all([
    keywordsForBM25
      ? searchViaBM25(keywordsForBM25, limit * 2)
      : Promise.resolve([]),
    embeddingsQuery
      ? searchViaEmbeddings(embeddingsQuery, limit * 2, minSimilarity)
      : Promise.resolve([]),
  ]);

  const bm25ForRRF = bm25Results.map((r) => ({
    chunk: r.content,
    score: r.score,
  }));

  const embeddingsForRRF = embeddingResults.map((r) => ({
    chunk: r.content,
    score: r.similarity,
  }));

  const rrfResults = reciprocalRankFusion([bm25ForRRF, embeddingsForRRF]);

  const bm25Map = new Map(bm25Results.map((r) => [r.content, r]));
  const embeddingMap = new Map(embeddingResults.map((r) => [r.content, r]));

  const getRRFResults = (): ChunkWithScores[] =>
    rrfResults.slice(0, limit).map((result) => {
      const bm25 = bm25Map.get(result.chunk);
      const embedding = embeddingMap.get(result.chunk);

      return {
        id: bm25?.id ?? embedding?.id ?? "",
        content: result.chunk,
        bm25Score: bm25?.score ?? 0,
        embeddingScore: embedding?.similarity ?? 0,
        rrfScore: result.score,
        rerankStatus: "not-passed" as const,
        pageNumber: bm25?.pageNumber ?? embedding?.pageNumber,
        hasVisual: bm25?.hasVisual ?? embedding?.hasVisual,
        documentId: bm25?.documentId ?? embedding?.documentId,
      };
    });

  if (!rerankCount || rerankCount === 0) {
    return getRRFResults();
  }

  const rerankerHealth = await checkRerankerHealth();
  if (rerankerHealth.status === "down") {
    logger.warn({
      event: "reranker_skipped",
      reason: "unhealthy",
      error: rerankerHealth.error,
    });
    return getRRFResults();
  }

  const topResultsForReranking = rrfResults.slice(0, rerankCount);

  const topResultsWithId = topResultsForReranking.map((result, i) => ({
    ...result,
    id: i,
  }));

  const topResultsAsMap = new Map(
    topResultsWithId.map((result) => [result.id, result])
  );

  const searchQuery = [keywordsForBM25, embeddingsQuery]
    .filter(Boolean)
    .join(" ");

  const chunksForRerank = topResultsWithId.map((result) => ({
    id: result.id,
    content: result.chunk,
  }));

  const rerankedIds = await rerank(chunksForRerank, searchQuery);

  const rerankOrderMap = new Map(
    rerankedIds.map((id, index) => [topResultsAsMap.get(id)?.chunk, index])
  );

  const approvedChunkSet = new Set(
    rerankedIds
      .map((id) => topResultsAsMap.get(id)?.chunk)
      .filter((chunk) => chunk !== undefined)
  );

  const passedToRerankerSet = new Set(
    topResultsForReranking.map((r) => r.chunk)
  );

  const chunksWithStatus = rrfResults.map((result) => {
    const bm25 = bm25Map.get(result.chunk);
    const embedding = embeddingMap.get(result.chunk);

    let rerankStatus: RerankStatus;
    let rerankOrder: number | undefined;

    if (approvedChunkSet.has(result.chunk)) {
      rerankStatus = "approved";
      rerankOrder = rerankOrderMap.get(result.chunk);
    } else if (passedToRerankerSet.has(result.chunk)) {
      rerankStatus = "rejected";
    } else {
      rerankStatus = "not-passed";
    }

    return {
      id: bm25?.id ?? embedding?.id ?? "",
      content: result.chunk,
      bm25Score: bm25?.score ?? 0,
      embeddingScore: embedding?.similarity ?? 0,
      rrfScore: result.score,
      rerankStatus,
      rerankOrder,
    };
  });

  const sortedResults = chunksWithStatus.sort((a, b) => {
    if (a.rerankStatus === "approved" && b.rerankStatus === "approved") {
      return (a.rerankOrder ?? 0) - (b.rerankOrder ?? 0);
    }
    if (a.rerankStatus === "approved") return -1;
    if (b.rerankStatus === "approved") return 1;

    if (a.rerankStatus === "rejected" && b.rerankStatus === "rejected") {
      return b.rrfScore - a.rrfScore;
    }
    if (a.rerankStatus === "rejected") return -1;
    if (b.rerankStatus === "rejected") return 1;

    return b.rrfScore - a.rrfScore;
  });

  return sortedResults.slice(0, limit);
}
