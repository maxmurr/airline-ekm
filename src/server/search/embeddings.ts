import type { VectorSearchResult } from "@/server/data-access/embeddings";
import { embedMany } from "ai";

import { CACHE_TAGS, CHUNKING, SEARCH } from "@/lib/constants";
import { cacheLife, cacheTag } from "@/lib/next-cache";
import {
  deleteAllEmbeddings,
  getEmbeddingCount,
  insertEmbeddingsBatch,
  searchByVector,
} from "@/server/data-access/embeddings";
import { provider } from "../../server/ai/provider";
import { createChunksIncremental } from "./chunks";

type EmbeddingStats = {
  total: number;
  embedded: number;
  batches: number;
  durationMs: number;
  retries: number;
  resumed: boolean;
};

type Chunk = {
  content: string;
  pageNumber?: number;
  hasVisual: boolean;
  documentId: string;
};

type BatchResult = {
  batchIndex: number;
  embeddings: number[][];
  chunks: Chunk[];
};

export type { VectorSearchResult };

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function generateEmbeddingsWithRetry(
  texts: string[],
  batchIndex: number
): Promise<{ embeddings: number[][]; retries: number }> {
  let lastError: Error | null = null;
  let retries = 0;

  for (let attempt = 0; attempt < CHUNKING.EMBEDDING_MAX_RETRIES; attempt++) {
    try {
      const { embeddings: result } = await embedMany({
        model: provider.embeddingModel("embedding-model"),
        values: texts,
      });
      return { embeddings: result, retries };
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      retries++;

      if (attempt < CHUNKING.EMBEDDING_MAX_RETRIES - 1) {
        const backoffMs =
          CHUNKING.EMBEDDING_RETRY_BASE_MS * Math.pow(2, attempt);
        console.warn(
          `Batch ${batchIndex} failed (attempt ${attempt + 1}/${CHUNKING.EMBEDDING_MAX_RETRIES}), retrying in ${backoffMs}ms...`
        );
        await sleep(backoffMs);
      }
    }
  }

  throw new Error(
    `Batch ${batchIndex} failed after ${CHUNKING.EMBEDDING_MAX_RETRIES} attempts: ${lastError?.message}`
  );
}

async function processBatch(
  chunks: Chunk[],
  batchIndex: number
): Promise<{ result: BatchResult; retries: number }> {
  const contents = chunks.map((chunk) => chunk.content);
  const { embeddings, retries } = await generateEmbeddingsWithRetry(
    contents,
    batchIndex
  );

  return {
    result: {
      batchIndex,
      embeddings,
      chunks,
    },
    retries,
  };
}

async function processBatchesConcurrently<T>(
  items: T[],
  concurrency: number,
  processor: (item: T, index: number) => Promise<void>
): Promise<void> {
  const queue = items.map((item, index) => ({ item, index }));
  const inFlight: Promise<void>[] = [];

  while (queue.length > 0 || inFlight.length > 0) {
    while (inFlight.length < concurrency && queue.length > 0) {
      const { item, index } = queue.shift()!;
      const promise = processor(item, index).then(() => {
        void inFlight.splice(inFlight.indexOf(promise), 1);
      });
      inFlight.push(promise);
    }

    if (inFlight.length > 0) {
      await Promise.race(inFlight);
    }
  }
}

export async function generateEmbedding(text: string): Promise<number[]> {
  "use cache";
  cacheLife("days");
  cacheTag(CACHE_TAGS.EMBEDDINGS);

  const { embeddings: result } = await embedMany({
    model: provider.embeddingModel("embedding-model"),
    values: [text],
  });
  const embedding = result[0];
  if (!embedding) {
    throw new Error("Failed to generate embedding");
  }
  return embedding;
}

export async function generateEmbeddings(texts: string[]): Promise<number[][]> {
  const { embeddings: result } = await embedMany({
    model: provider.embeddingModel("embedding-model"),
    values: texts,
  });
  return result;
}

export async function embedChunks(options?: {
  resume?: boolean;
}): Promise<EmbeddingStats> {
  const startTime = Date.now();
  const { resume = false } = options ?? {};

  console.log("Creating chunks...");
  const chunks = await createChunksIncremental();
  console.log(`  Created ${chunks.length} chunks`);

  let startFromChunk = 0;
  let resumed = resume;

  if (resume) {
    const existingCount = await getEmbeddingCount();
    if (existingCount > 0 && existingCount < chunks.length) {
      startFromChunk = existingCount;
      resumed = true;
      console.log(
        `Resuming from chunk ${startFromChunk} (${existingCount} already embedded)`
      );
    } else if (existingCount >= chunks.length) {
      console.log("All chunks already embedded, nothing to do");
      return {
        total: chunks.length,
        embedded: existingCount,
        batches: 0,
        durationMs: Date.now() - startTime,
        retries: 0,
        resumed: true,
      };
    }
  }

  if (!resumed) {
    await deleteAllEmbeddings();
    console.log("Cleared existing embeddings");
  }

  const chunksToProcess = resumed ? chunks.slice(startFromChunk) : chunks;

  const batches: Chunk[][] = [];
  for (
    let i = 0;
    i < chunksToProcess.length;
    i += CHUNKING.EMBEDDING_BATCH_SIZE
  ) {
    batches.push(chunksToProcess.slice(i, i + CHUNKING.EMBEDDING_BATCH_SIZE));
  }

  console.log(
    `Processing ${batches.length} batches with concurrency ${CHUNKING.EMBEDDING_CONCURRENCY}...`
  );

  let totalEmbedded = resumed ? startFromChunk : 0;
  let totalRetries = 0;
  let completedBatches = 0;

  const pendingInserts = new Map<number, BatchResult>();
  let nextInsertIndex = 0;

  await processBatchesConcurrently(
    batches,
    CHUNKING.EMBEDDING_CONCURRENCY,
    async (batch, batchIndex) => {
      const { result, retries } = await processBatch(batch, batchIndex);
      totalRetries += retries;

      pendingInserts.set(batchIndex, result);

      while (pendingInserts.has(nextInsertIndex)) {
        const toInsert = pendingInserts.get(nextInsertIndex)!;
        pendingInserts.delete(nextInsertIndex);

        const embeddingsData = toInsert.chunks.map((chunk, idx) => {
          const embedding = toInsert.embeddings[idx];
          if (!embedding) {
            throw new Error(
              `Missing embedding for chunk at index ${idx} in batch ${toInsert.batchIndex}`
            );
          }
          return {
            content: chunk.content,
            embedding,
            pageNumber: chunk.pageNumber,
            hasVisual: chunk.hasVisual,
            documentId: chunk.documentId,
          };
        });

        await insertEmbeddingsBatch(embeddingsData);
        totalEmbedded += toInsert.chunks.length;
        completedBatches++;
        nextInsertIndex++;

        const progress = ((totalEmbedded / chunks.length) * 100).toFixed(1);
        console.log(
          `Embedded batch ${completedBatches}/${batches.length} (${totalEmbedded}/${chunks.length} chunks, ${progress}%)`
        );
      }
    }
  );

  const durationMs = Date.now() - startTime;
  const stats: EmbeddingStats = {
    total: chunks.length,
    embedded: totalEmbedded,
    batches: completedBatches,
    durationMs,
    retries: totalRetries,
    resumed,
  };

  const durationSec = (durationMs / 1000).toFixed(1);
  const chunksPerSec = (totalEmbedded / (durationMs / 1000)).toFixed(1);
  console.log(
    `\nEmbedding complete: ${totalEmbedded} chunks in ${durationSec}s (${chunksPerSec} chunks/sec)`
  );
  if (totalRetries > 0) {
    console.log(`  Total retries: ${totalRetries}`);
  }
  if (resumed) {
    console.log(`  Resumed from existing checkpoint`);
  }

  return stats;
}

export async function searchViaEmbeddings(
  query: string,
  limit: number = SEARCH.RESULT_LIMIT,
  minSimilarity: number = SEARCH.MIN_SIMILARITY_EMBEDDING
): Promise<VectorSearchResult[]> {
  const queryEmbedding = await generateEmbedding(query);
  return searchByVector(queryEmbedding, minSimilarity, limit);
}
