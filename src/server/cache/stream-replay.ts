import { simulateReadableStream } from "ai";

import { SEMANTIC_CACHE } from "@/lib/constants";

export type ReplayOptions = {
  initialDelayMs?: number;
  chunkDelayMs?: number;
};

export function replayCachedResponse<T>(
  chunks: T[],
  options?: ReplayOptions
): ReadableStream<T> {
  return simulateReadableStream({
    chunks,
    initialDelayInMs:
      options?.initialDelayMs ?? SEMANTIC_CACHE.REPLAY_INITIAL_DELAY_MS,
    chunkDelayInMs:
      options?.chunkDelayMs ?? SEMANTIC_CACHE.REPLAY_CHUNK_DELAY_MS,
  });
}
