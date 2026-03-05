import type { EndpointType } from "@/server/data-access/semantic-cache";

import { SEMANTIC_CACHE } from "@/lib/constants";
import {
  deleteAllCacheEntries,
  findSimilarCacheEntry,
  incrementHitCount,
  insertCacheEntry,
} from "@/server/data-access/semantic-cache";
import { generateEmbedding } from "@/server/search/embeddings";
import { generateContextHash } from "./context-hash";

type MessageLike = {
  role: string;
  content?: string;
  parts?: Array<{ type: string; text?: string }>;
};

export type CachedResponse = {
  id: string;
  originalQuery: string;
  responseChunks: unknown[];
  similarity: number;
};

export async function findCachedResponse(
  query: string,
  messages: MessageLike[],
  endpointType: EndpointType
): Promise<CachedResponse | null> {
  const [queryEmbedding, contextHash] = await Promise.all([
    generateEmbedding(query),
    generateContextHash(messages),
  ]);

  const cached = await findSimilarCacheEntry(
    queryEmbedding,
    contextHash,
    endpointType,
    SEMANTIC_CACHE.SIMILARITY_THRESHOLD
  );

  if (!cached) {
    return null;
  }

  void incrementHitCount(cached.id);

  return cached;
}

export async function saveCachedResponse(
  query: string,
  messages: MessageLike[],
  endpointType: EndpointType,
  responseChunks: unknown[]
): Promise<string> {
  const serialized = JSON.stringify(responseChunks);
  if (serialized.length > SEMANTIC_CACHE.MAX_RESPONSE_SIZE_BYTES) {
    throw new Error(
      `Response too large to cache: ${serialized.length} bytes exceeds ${SEMANTIC_CACHE.MAX_RESPONSE_SIZE_BYTES} bytes limit`
    );
  }

  const [queryEmbedding, contextHash] = await Promise.all([
    generateEmbedding(query),
    generateContextHash(messages),
  ]);

  const expiresAt = new Date(
    Date.now() + SEMANTIC_CACHE.TTL_HOURS * 60 * 60 * 1000
  );

  return insertCacheEntry({
    queryEmbedding,
    contextHash,
    endpointType,
    originalQuery: query,
    responseChunks,
    expiresAt,
  });
}

export async function clearSemanticCache(): Promise<void> {
  await deleteAllCacheEntries();
}

export { type EndpointType } from "@/server/data-access/semantic-cache";
