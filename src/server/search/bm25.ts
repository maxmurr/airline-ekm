import type { BM25SearchResult } from "@/server/data-access/chunks";

import { searchByBM25 } from "@/server/data-access/chunks";

export type { BM25SearchResult };

export async function searchViaBM25(
  query: string,
  limit = 10
): Promise<BM25SearchResult[]> {
  return searchByBM25(query, limit);
}
