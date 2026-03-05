import type { RerankingModelV3 } from "@ai-sdk/provider";
import type { LanguageModelMiddleware } from "ai";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { customProvider, wrapLanguageModel } from "ai";

import { env } from "@/env";

globalThis.AI_SDK_LOG_WARNINGS = false;

function createRunPodRerankingModel(baseUrl: string): RerankingModelV3 {
  return {
    specificationVersion: "v3",
    provider: "runpod",
    modelId: "mixedbread-ai/mxbai-rerank-large-v2",
    async doRerank({ documents, query, topN, abortSignal, headers }) {
      const response = await fetch(`${baseUrl}/v1/rerank`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify({
          model: "mixedbread-ai/mxbai-rerank-large-v2",
          query,
          documents:
            documents.type === "text"
              ? documents.values
              : documents.values.map((v) => JSON.stringify(v)),
          top_n: topN,
        }),
        signal: abortSignal,
      });

      if (!response.ok) {
        throw new Error(`Reranker request failed: ${response.statusText}`);
      }

      const data = (await response.json()) as {
        results: { index: number; relevance_score: number }[];
      };
      return {
        ranking: data.results.map((r) => ({
          index: r.index,
          relevanceScore: r.relevance_score,
        })),
      };
    },
  };
}

export const openrouter = createOpenRouter({
  apiKey: env.OPENROUTER_API_KEY,
  extraBody: {
    usage: { include: true },
  },
});

const middleware: LanguageModelMiddleware[] = [];

if (process.env.NODE_ENV === "development") {
  const { devToolsMiddleware } = await import("@ai-sdk/devtools");
  middleware.push(devToolsMiddleware());
}

export const provider = customProvider({
  languageModels: {
    "chat-model": wrapLanguageModel({
      // @ts-expect-error - OpenRouterCompletionLanguageModel is not assignable to LanguageModelV3
      model: openrouter("qwen/qwen3-vl-30b-a3b-instruct"),
      middleware,
    }),
  },
  embeddingModels: {
    // @ts-expect-error - OpenRouterEmbeddingModel v2 not assignable to EmbeddingModelV3
    "embedding-model": openrouter.textEmbeddingModel("baai/bge-m3"),
  },
  rerankingModels: {
    reranker: createRunPodRerankingModel(env.RUNPOD_RERANKER_URL),
  },
});
