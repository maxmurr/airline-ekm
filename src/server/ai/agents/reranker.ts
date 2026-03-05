import { rerank as aiRerank } from "ai";

import { env } from "@/env";
import { CACHE_TAGS } from "@/lib/constants";
import { cacheLife, cacheTag } from "@/lib/next-cache";
import { logger } from "@/server/logger";
import { provider } from "../provider";

let healthCache: { healthy: boolean; timestamp: number } | null = null;
const HEALTH_CACHE_TTL_MS = 30_000;
const HEALTH_CHECK_TIMEOUT_MS = 3_000;

export type RerankerHealthResult = {
  status: "up" | "down";
  latencyMs?: number;
  error?: string;
};

export async function checkRerankerHealth(): Promise<RerankerHealthResult> {
  const startTime = Date.now();

  if (healthCache && Date.now() - healthCache.timestamp < HEALTH_CACHE_TTL_MS) {
    return {
      status: healthCache.healthy ? "up" : "down",
      latencyMs: 0,
    };
  }

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(
      () => controller.abort(),
      HEALTH_CHECK_TIMEOUT_MS
    );

    const response = await fetch(`${env.RUNPOD_RERANKER_URL}/health`, {
      method: "GET",
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    const latencyMs = Date.now() - startTime;
    const healthy = response.ok;

    healthCache = { healthy, timestamp: Date.now() };

    return {
      status: healthy ? "up" : "down",
      latencyMs,
    };
  } catch (error) {
    const latencyMs = Date.now() - startTime;
    const errorMessage =
      error instanceof Error ? error.message : "Unknown error";

    healthCache = { healthy: false, timestamp: Date.now() };

    logger.warn({
      event: "reranker_health_check_failed",
      latencyMs,
      error: errorMessage,
    });

    return {
      status: "down",
      latencyMs,
      error: errorMessage,
    };
  }
}

export type RerankChunk = {
  id: number;
  content: string;
};

async function reranker(
  chunks: RerankChunk[],
  query: string
): Promise<number[]> {
  const startTime = Date.now();

  logger.info({
    event: "reranker_start",
    query,
    chunkCount: chunks.length,
  });

  try {
    const { ranking } = await aiRerank({
      model: provider.rerankingModel("reranker"),
      documents: chunks.map((c) => c.content),
      query,
    });

    const duration = Date.now() - startTime;

    logger.info({
      event: "reranker_success",
      duration,
      query,
      chunkCount: chunks.length,
      rankedCount: ranking.length,
    });

    return ranking.map((r) => chunks[r.originalIndex]?.id ?? 0);
  } catch (error) {
    const duration = Date.now() - startTime;

    logger.error({
      event: "reranker_error",
      duration,
      query,
      chunkCount: chunks.length,
      error: error instanceof Error ? error.message : "Unknown error",
    });

    throw error;
  }
}

export async function rerank(
  chunks: RerankChunk[],
  query: string
): Promise<number[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CACHE_TAGS.RERANKER);

  try {
    return await reranker(chunks, query);
  } catch {
    return [];
  }
}
