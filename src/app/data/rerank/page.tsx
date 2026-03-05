import type { Metadata } from "next";

import { getChunks } from "@/lib/services/chunks.server";
import { chunkSearchParamsSchema } from "@/lib/validations/api";
import { ChunkViewerWithReranking } from "./_components/ChunkViewerWithReranking";

export const metadata: Metadata = {
  title: "Rerank Viewer",
  description:
    "Browse and search documentation chunks with LLM-powered reranking",
};

export default async function ChunkViewerWithRerankingPage({
  searchParams,
}: PageProps<"/data/rerank">) {
  const resolvedSearchParams = await searchParams;
  const { keywords, semantic, page, pageSize, rerankCount } =
    chunkSearchParamsSchema.parse(resolvedSearchParams);

  const chunksPromise = getChunks({
    keywords,
    semantic,
    page,
    pageSize,
    rerankCount,
  });

  return (
    <ChunkViewerWithReranking
      chunksPromise={chunksPromise}
      currentKeywords={keywords}
      currentSemantic={semantic}
      currentRerankCount={rerankCount}
    />
  );
}
