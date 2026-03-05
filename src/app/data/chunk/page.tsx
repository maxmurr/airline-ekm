import type { Metadata } from "next";

import { getChunks } from "@/lib/services/chunks.server";
import { chunkSearchParamsSchema } from "@/lib/validations/api";
import { ChunkViewer } from "./_components/ChunkViewer";

export const metadata: Metadata = {
  title: "Chunk Viewer",
  description: "Browse and search documentation chunks without reranking",
};

export default async function ChunkViewerPage({
  searchParams,
}: PageProps<"/data/chunk">) {
  const resolvedSearchParams = await searchParams;
  const { keywords, semantic, page, pageSize, orderBy } =
    chunkSearchParamsSchema.parse(resolvedSearchParams);

  const chunksPromise = getChunks({
    keywords,
    semantic,
    page,
    pageSize,
    orderBy,
    rerankCount: 0,
  });

  return (
    <ChunkViewer
      chunksPromise={chunksPromise}
      currentKeywords={keywords}
      currentSemantic={semantic}
      currentOrderBy={orderBy}
    />
  );
}
