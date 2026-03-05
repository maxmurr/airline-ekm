import { and, cosineDistance, desc, eq, gt, lt, sql } from "drizzle-orm";

import { db } from "@/server/db";
import { semanticCache } from "@/server/db/schema";

export type EndpointType = "full" | "minimal" | "legal";

export type SemanticCacheEntry = {
  id: string;
  originalQuery: string;
  responseChunks: unknown[];
  similarity: number;
};

export type InsertSemanticCacheData = {
  queryEmbedding: number[];
  contextHash: string;
  endpointType: EndpointType;
  originalQuery: string;
  responseChunks: unknown[];
  expiresAt: Date;
};

export async function findSimilarCacheEntry(
  queryEmbedding: number[],
  contextHash: string,
  endpointType: EndpointType,
  similarityThreshold: number
): Promise<SemanticCacheEntry | null> {
  const similarity = sql<number>`1 - (${cosineDistance(
    semanticCache.queryEmbedding,
    queryEmbedding
  )})`;

  const results = await db
    .select({
      id: semanticCache.id,
      originalQuery: semanticCache.originalQuery,
      responseChunks: semanticCache.responseChunks,
      similarity,
    })
    .from(semanticCache)
    .where(
      and(
        gt(similarity, similarityThreshold),
        eq(semanticCache.contextHash, contextHash),
        eq(semanticCache.endpointType, endpointType),
        gt(semanticCache.expiresAt, new Date())
      )
    )
    .orderBy(desc(similarity))
    .limit(1);

  if (results.length === 0) {
    return null;
  }

  return results[0] as SemanticCacheEntry;
}

export async function incrementHitCount(id: string): Promise<void> {
  await db
    .update(semanticCache)
    .set({
      hitCount: sql`${semanticCache.hitCount} + 1`,
      lastAccessedAt: new Date(),
    })
    .where(eq(semanticCache.id, id));
}

export async function insertCacheEntry(
  data: InsertSemanticCacheData
): Promise<string> {
  const result = await db
    .insert(semanticCache)
    .values({
      queryEmbedding: data.queryEmbedding,
      contextHash: data.contextHash,
      endpointType: data.endpointType,
      originalQuery: data.originalQuery,
      responseChunks: data.responseChunks,
      expiresAt: data.expiresAt,
    })
    .returning({ id: semanticCache.id });

  return result[0]!.id;
}

export async function deleteExpiredEntries(): Promise<number> {
  const result = await db
    .delete(semanticCache)
    .where(lt(semanticCache.expiresAt, new Date()))
    .returning({ id: semanticCache.id });

  return result.length;
}

export async function deleteAllCacheEntries(): Promise<void> {
  // eslint-disable-next-line drizzle/enforce-delete-with-where
  await db.delete(semanticCache);
}
