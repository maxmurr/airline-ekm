export type RerankStatus = "approved" | "rejected" | "not-passed";

export type ChunkWithScores = {
  id: string;
  content: string;
  bm25Score: number;
  embeddingScore: number;
  rrfScore: number;
  rerankStatus: RerankStatus;
  rerankOrder?: number;
  pageNumber?: number | null;
  hasVisual?: boolean | null;
  documentId?: string | null;
};

export type ChunksResponse = {
  chunks: Array<{
    index: number;
    content: string;
    bm25Score: number;
    embeddingScore: number;
    rrfScore: number;
    rerankStatus: RerankStatus;
  }>;
  stats: {
    total: number;
    avgChars: number;
    pageCount: number;
    currentPage: number;
    minScore: number;
    maxScore: number;
  };
};

export type DocumentGroup = {
  documentId: string;
  documentDownloadUrl: string | null;
  totalChunks: number;
  avgScore: number;
  chunks: Array<{
    id: string;
    content: string;
    score: number;
    pageNumber?: number | null;
    hasVisual?: boolean | null;
  }>;
};
