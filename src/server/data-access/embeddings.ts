import { cosineDistance, count, desc, gt, sql } from "drizzle-orm";

import { db } from "@/server/db";
import { embeddings } from "@/server/db/schema";

export type InsertEmbeddingData = {
  content: string;
  embedding: number[];
  pageNumber?: number;
  hasVisual: boolean;
  documentId: string;
};

export type VectorSearchResult = {
  id: string;
  content: string;
  similarity: number;
  pageNumber: number | null;
  hasVisual: boolean | null;
  documentId: string | null;
};

export async function deleteAllEmbeddings(): Promise<void> {
  // eslint-disable-next-line drizzle/enforce-delete-with-where
  await db.delete(embeddings);
}

export async function getEmbeddingCount(): Promise<number> {
  const result = await db.select({ count: count() }).from(embeddings);
  return result[0]?.count ?? 0;
}

export async function insertEmbeddingsBatch(
  data: InsertEmbeddingData[]
): Promise<void> {
  await db.insert(embeddings).values(
    data.map((item) => ({
      content: item.content,
      embedding: item.embedding,
      pageNumber: item.pageNumber,
      hasVisual: item.hasVisual,
      documentId: item.documentId,
    }))
  );
}

export async function searchByVector(
  queryEmbedding: number[],
  minSimilarity: number,
  limit: number
): Promise<VectorSearchResult[]> {
  const similarity = sql<number>`1 - (${cosineDistance(
    embeddings.embedding,
    queryEmbedding
  )})`;

  const results = await db
    .select({
      id: embeddings.id,
      content: embeddings.content,
      similarity,
      pageNumber: embeddings.pageNumber,
      hasVisual: embeddings.hasVisual,
      documentId: embeddings.documentId,
    })
    .from(embeddings)
    .where(gt(similarity, minSimilarity))
    .orderBy(desc(similarity))
    .limit(limit);

  return results;
}
