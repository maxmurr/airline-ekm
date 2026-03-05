import { z } from "zod";

import { SEARCH } from "@/lib/constants";

export const rerankStatusSchema = z.enum([
  "approved",
  "rejected",
  "not-passed",
]);

export const chunkSchema = z.object({
  index: z.number(),
  content: z.string(),
  bm25Score: z.number(),
  embeddingScore: z.number(),
  rrfScore: z.number(),
  rerankStatus: rerankStatusSchema,
});

export const statsSchema = z.object({
  total: z.number(),
  avgChars: z.number(),
  pageCount: z.number(),
  currentPage: z.number(),
  minScore: z.number(),
  maxScore: z.number(),
});

export const chunksResponseSchema = z.object({
  chunks: z.array(chunkSchema),
  stats: statsSchema,
});

export type ChunksResponseValidated = z.infer<typeof chunksResponseSchema>;

export const chunkSearchParamsSchema = z.object({
  keywords: z.string().optional(),
  semantic: z.string().optional(),
  page: z.coerce.number().catch(1),
  pageSize: z.coerce.number().catch(SEARCH.DEFAULT_PAGE_SIZE),
  orderBy: z.enum(["rrf", "bm25", "semantic"]).catch("rrf"),
  rerankCount: z.coerce.number().catch(SEARCH.RERANK_COUNT),
});

export type ChunkSearchParams = z.infer<typeof chunkSearchParamsSchema>;
