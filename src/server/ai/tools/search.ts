import type { ToolResultOutput } from "@ai-sdk/provider-utils";
import { tool, zodSchema } from "ai";
import { z } from "zod";

import { SEARCH } from "@/lib/constants";
import type { DocumentGroup } from "@/lib/types";
import { logger } from "@/server/logger";
import { searchChunks } from "@/server/search/hybrid";
import {
  getDocumentAsPresignedUrl,
  getPageImageAsPresignedUrl,
} from "@/server/storage/s3";

// Content part types for multimodal tool output
type TextContentPart = { type: "text"; text: string };
type FileUrlContentPart = {
  type: "image-url";
  url: string;
};
type ContentPart = TextContentPart | FileUrlContentPart;

type ChunkResult = {
  id: string;
  content: string;
  score: number;
  pageNumber?: number | null;
  hasVisual?: boolean | null;
  documentId?: string | null;
  pageImageUrl?: string | null;
};

type SearchResult = {
  chunks: ChunkResult[];
  documentGroups: DocumentGroup[];
};

type SearchInput = {
  keywords?: string;
  searchQuery?: string;
};

const searchInputSchema = z.object({
  keywords: z
    .string()
    .describe("Exact keywords for BM25 search (names, codes, specific terms)")
    .optional(),
  searchQuery: z
    .string()
    .describe("Natural language query for semantic search (broader concepts)")
    .optional(),
});

const DEFAULT_DESCRIPTION =
  "Search aircraft documentation using both keyword and semantic search. Returns most relevant chunks ranked by reciprocal rank fusion with LLM reranking. When chunks contain diagrams or figures, the corresponding page images are included for visual reference.";

/**
 * Group chunks by their source document and generate download URLs
 */
async function groupChunksByDocument(
  chunks: ChunkResult[]
): Promise<DocumentGroup[]> {
  const groupMap = new Map<string, ChunkResult[]>();

  // Group chunks by documentId
  for (const chunk of chunks) {
    const docId = chunk.documentId ?? "unknown";
    if (!groupMap.has(docId)) {
      groupMap.set(docId, []);
    }
    groupMap.get(docId)!.push(chunk);
  }

  // Convert to DocumentGroup array with download URLs
  const groups: DocumentGroup[] = await Promise.all(
    Array.from(groupMap.entries()).map(async ([documentId, docChunks]) => {
      const documentDownloadUrl =
        documentId !== "unknown"
          ? await getDocumentAsPresignedUrl(documentId)
          : null;

      const totalScore = docChunks.reduce((sum, c) => sum + c.score, 0);

      return {
        documentId,
        documentDownloadUrl,
        totalChunks: docChunks.length,
        avgScore: totalScore / docChunks.length,
        chunks: docChunks.map((c) => ({
          id: c.id,
          content: c.content,
          score: c.score,
          pageNumber: c.pageNumber,
          hasVisual: c.hasVisual,
        })),
      };
    })
  );

  // Sort by average score descending
  return groups.sort((a, b) => b.avgScore - a.avgScore);
}

/**
 * Create a search tool with a custom description
 */
export const createSearchTool = (description: string = DEFAULT_DESCRIPTION) => {
  return tool({
    description,
    inputSchema: zodSchema(searchInputSchema),
    execute: async ({
      keywords,
      searchQuery,
    }: SearchInput): Promise<SearchResult> => {
      const startTime = Date.now();

      logger.info({
        event: "search_tool_start",
        keywords,
        searchQuery,
      });

      try {
        const results = await searchChunks(
          keywords,
          searchQuery,
          SEARCH.RERANK_COUNT,
          SEARCH.RESULT_LIMIT,
          SEARCH.MIN_SIMILARITY_HYBRID
        );

        const approvedChunks = results.filter(
          (r) => r.rerankStatus === "approved"
        );

        // Fallback to RRF results when reranker is down (no approved chunks)
        const chunksToReturn =
          approvedChunks.length > 0 ? approvedChunks : results;

        // Generate presigned URLs for chunks with visual content
        const mappedChunks = await Promise.all(
          chunksToReturn.map(async (r) => {
            let pageImageUrl: string | null = null;

            // If chunk has visual content and we have page/document info, generate presigned URL
            if (r.hasVisual && r.pageNumber && r.documentId) {
              console.log("generating presigned URL for chunk", r.id);
              pageImageUrl = await getPageImageAsPresignedUrl(
                r.documentId,
                r.pageNumber
              );
            }

            return {
              id: r.id,
              content: r.content,
              score: r.rrfScore,
              pageNumber: r.pageNumber,
              hasVisual: r.hasVisual,
              documentId: r.documentId,
              pageImageUrl,
            };
          })
        );

        // Group chunks by document
        const documentGroups = await groupChunksByDocument(mappedChunks);

        const visualChunksCount = mappedChunks.filter(
          (c) => c.pageImageUrl
        ).length;
        const duration = Date.now() - startTime;

        logger.info({
          event: "search_tool_success",
          duration,
          totalResults: results.length,
          approvedResults: approvedChunks.length,
          returnedResults: mappedChunks.length,
          visualChunksWithImages: visualChunksCount,
          documentGroupCount: documentGroups.length,
          rerankerUsed: approvedChunks.length > 0,
          keywords,
          searchQuery,
        });

        return {
          chunks: mappedChunks,
          documentGroups,
        };
      } catch (error) {
        const duration = Date.now() - startTime;

        logger.error({
          event: "search_tool_error",
          duration,
          keywords,
          searchQuery,
          error: error instanceof Error ? error.message : "Unknown error",
        });

        if (process.env.NODE_ENV === "production") {
          throw new Error("Search failed. Please try again.");
        }

        throw error;
      }
    },
    // Convert tool result to multimodal content with images
    toModelOutput: (result: SearchResult): ToolResultOutput => {
      const contentParts: ContentPart[] = [];

      // Add text summary with chunks and document groups
      const outputData = {
        chunks: result.chunks.map((chunk) => ({
          id: chunk.id,
          content: chunk.content,
          score: chunk.score,
          pageNumber: chunk.pageNumber,
          hasVisual: chunk.hasVisual,
          documentId: chunk.documentId,
        })),
        documentGroups: result.documentGroups.map((group) => ({
          documentId: group.documentId,
          documentDownloadUrl: group.documentDownloadUrl,
          totalChunks: group.totalChunks,
          avgScore: group.avgScore,
        })),
      };

      contentParts.push({
        type: "text",
        text: JSON.stringify(outputData, null, 2),
      });

      // Add images for chunks with visual content (using presigned URLs)
      for (const chunk of result.chunks) {
        if (chunk.pageImageUrl && chunk.pageNumber && chunk.documentId) {
          // Add a text label for the image
          contentParts.push({
            type: "text",
            text: `\n[Page ${chunk.pageNumber} image from ${chunk.documentId} - contains visual diagram/figure referenced in chunk ${chunk.id}]:`,
          });

          // Add the image as file-url (presigned URL expires in ~2 minutes)
          contentParts.push({
            type: "image-url",
            url: chunk.pageImageUrl,
          });
        }
      }

      // Log what's being sent to the model
      const textParts = contentParts.filter((p) => p.type === "text").length;
      const imageParts = contentParts.filter(
        (p) => p.type === "image-url"
      ).length;

      logger.info({
        event: "search_tool_model_output",
        totalContentParts: contentParts.length,
        textParts,
        imageParts,
        imageUrls: contentParts
          .filter((p): p is FileUrlContentPart => p.type === "image-url")
          .map((p) => p.url),
        chunks: result.chunks.map((c) => ({
          id: c.id,
          hasVisual: c.hasVisual,
          hasImageUrl: !!c.pageImageUrl,
          pageImageUrl: c.pageImageUrl,
          pageNumber: c.pageNumber,
          documentId: c.documentId,
          contentLength: c.content.length,
        })),
        documentGroups: result.documentGroups.length,
      });

      return {
        type: "content",
        value: contentParts,
      };
    },
  });
};

/**
 * Default search tool for backward compatibility (aviation domain)
 */
export const searchTool = () => createSearchTool(DEFAULT_DESCRIPTION);
