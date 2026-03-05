import { count, sql } from "drizzle-orm";

import { db } from "@/server/db";
import { embeddings } from "@/server/db/schema";

export type ChunkBasic = {
  id: string;
  content: string;
};

export type BM25SearchResult = {
  id: string;
  content: string;
  score: number;
  pageNumber: number | null;
  hasVisual: boolean | null;
  documentId: string | null;
};

export async function getAllChunks(pagination?: {
  page: number;
  pageSize: number;
}): Promise<{ chunks: ChunkBasic[]; total: number }> {
  const page = pagination?.page ?? 1;
  const pageSize = pagination?.pageSize ?? 20;

  const [chunks, countResult] = await Promise.all([
    db
      .select({
        id: embeddings.id,
        content: embeddings.content,
      })
      .from(embeddings)
      .limit(pageSize)
      .offset((page - 1) * pageSize),
    db.select({ count: count() }).from(embeddings),
  ]);

  return { chunks, total: countResult[0]?.count ?? 0 };
}

export async function searchByBM25(
  query: string,
  limit: number
): Promise<BM25SearchResult[]> {
  const results = await db.execute<BM25SearchResult>(sql`
    SELECT
      id,
      content,
      paradedb.score(id)::float as score,
      page_number as "pageNumber",
      has_visual as "hasVisual",
      document_id as "documentId"
    FROM embeddings
    WHERE content @@@ ${query}
    ORDER BY score DESC
    LIMIT ${limit}
  `);

  return results.map((result) => ({
    id: result.id,
    content: result.content,
    score: result.score,
    pageNumber: result.pageNumber,
    hasVisual: result.hasVisual,
    documentId: result.documentId,
  }));
}
