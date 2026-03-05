import type { EvalDatasetItem } from "@/server/db/schema";

/** Score response from the evaluator LLM */
export interface EvalScoreResponse {
  score: number | string; // number for score mode, string for enum mode
  reason: string;
}

/** Timing metrics for a single evaluation */
export interface EvalTimingMetrics {
  timeToFirstToken?: number; // ms
  generationDuration: number; // ms for target LLM response
  evaluationDuration: number; // ms for evaluator LLM scoring
  generationTokens: number; // Tokens consumed by target LLM
  evaluationTokens: number; // Tokens consumed by evaluator LLM
}

/** Result of evaluating a single dataset item with a single rule */
export interface EvalItemResult {
  itemIndex: number;
  item: EvalDatasetItem;
  ruleId: string;
  actualOutput: string | null;
  score: number | null;
  enumValue?: string | null;
  reason: string | null;
  status: "success" | "failure" | "error";
  metrics: EvalTimingMetrics | null;
  errorMessage?: string;
}

/** Configuration for running an evaluation */
export interface EvalRunConfig {
  datasetId: string;
  ruleIds: string[];
  targetModel: string;
  runName?: string;
}

/** Progress callback for evaluation runs */
export interface EvalProgressCallback {
  onItemStart?: (itemIndex: number, total: number) => void;
  onItemComplete?: (
    result: EvalItemResult,
    completed: number,
    total: number
  ) => void;
  onRunComplete?: (summary: EvalRunSummary) => void;
}

/** Summary of an evaluation run */
export interface EvalRunSummary {
  runId: string;
  totalItems: number;
  completedItems: number;
  successCount: number;
  failureCount: number;
  errorCount: number;
  averageScore: number | null;
  totalDuration: number;
  totalTokensConsumed: number;
}

/** Enum value with pass/fail indicator */
export interface EnumValueItem {
  value: string;
  isPass: boolean;
}

/** Rule with parsed prompt template */
export interface EvalRuleConfig {
  id: string;
  name: string;
  ruleType: "llm-judge" | "code-based";
  evaluationMode: "score" | "enum" | "contain" | "match" | "regex";
  promptTemplate: string | null;
  model: string | null;
  threshold: number;
  enumValues: EnumValueItem[] | null;
  pattern: string | null;
}

/** Dataset with items for evaluation */
export interface EvalDatasetConfig {
  id: string;
  name: string;
  items: EvalDatasetItem[];
}
