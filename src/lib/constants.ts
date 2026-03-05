export const SEARCH = {
  RRF_K: 60,
  RESULT_LIMIT: 10,
  RERANK_COUNT: 10,
  MIN_SIMILARITY_HYBRID: 0.3,
  MIN_SIMILARITY_EMBEDDING: 0.5,
  DEFAULT_PAGE_SIZE: 20,
} as const;

export const CHUNKING = {
  CHUNK_SIZE: 2000,
  MIN_CHUNK_LENGTH: 50,
  MAX_OVERFLOW_RATIO: 1.5,
  EMBEDDING_BATCH_SIZE: 300,
  EMBEDDING_CONCURRENCY: 3,
  EMBEDDING_MAX_RETRIES: 3,
  EMBEDDING_RETRY_BASE_MS: 1000,
} as const;

export const AGENT = {
  MAX_HISTORY_MESSAGES: 5,
  MAX_STEPS: 5,
  MAX_RETRIES: 3,
} as const;

export const SEMANTIC_CACHE = {
  SIMILARITY_THRESHOLD: 0.9,
  TTL_HOURS: 24,
  REPLAY_INITIAL_DELAY_MS: 50,
  REPLAY_CHUNK_DELAY_MS: 15,
  MAX_RESPONSE_SIZE_BYTES: 1024 * 1024, // 1MB max cached response
} as const;

export const CACHE_TAGS = {
  CHUNKS: "chunks",
  SEARCH: "search",
  EMBEDDINGS: "embeddings",
  RERANKER: "reranker-agent",
  EVAL_RULES: "eval-rules",
  EVAL_DATASETS: "eval-datasets",
  EVAL_RUNS: "eval-runs",
  EVAL_RESULTS: "eval-results",
  SEMANTIC_CACHE: "semantic-cache",
} as const;

export const ALL_CACHE_TAGS = Object.values(CACHE_TAGS);
