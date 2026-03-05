import { z } from "zod";

import { SEARCH } from "@/lib/constants";

// ============================================================================
// Eval Rules
// ============================================================================

export const ruleTypeValues = ["llm-judge", "code-based"] as const;
export const evaluationModeValues = [
  "score",
  "enum",
  "contain",
  "match",
  "regex",
] as const;
export const humanLabelTypeValues = ["score", "enum", "pass_fail"] as const;

export const enumValueItemSchema = z.object({
  value: z.string().min(1, "Enum value is required"),
  isPass: z.boolean(),
});

export type EnumValueItem = z.infer<typeof enumValueItemSchema>;

export const evalRuleSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  ruleType: z.enum(ruleTypeValues),
  evaluationMode: z.enum(evaluationModeValues),
  promptTemplate: z.string().nullable(),
  model: z.string().nullable(),
  threshold: z.number().min(0).max(1),
  enumValues: z.array(enumValueItemSchema).nullable(),
  pattern: z.string().nullable(),
  isActive: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type EvalRule = z.infer<typeof evalRuleSchema>;

export const createEvalRuleSchema = z
  .object({
    name: z.string().min(1, "Name is required").max(255),
    description: z.string().optional(),
    ruleType: z.enum(ruleTypeValues).default("llm-judge"),
    evaluationMode: z.enum(evaluationModeValues),
    promptTemplate: z.string().optional(),
    model: z.string().optional(),
    threshold: z.number().min(0).max(1).default(0.7),
    enumValues: z.array(enumValueItemSchema).optional(),
    pattern: z.string().optional(),
    isActive: z.boolean().default(true),
  })
  .refine(
    (data) => {
      // Validation: llm-judge must have mode "score" or "enum"
      if (data.ruleType === "llm-judge") {
        return ["score", "enum"].includes(data.evaluationMode);
      }
      // Validation: code-based must have mode "contain", "match", or "regex"
      if (data.ruleType === "code-based") {
        return ["contain", "match", "regex"].includes(data.evaluationMode);
      }
      return true;
    },
    { message: "Invalid evaluation mode for rule type" }
  )
  .refine(
    (data) => {
      // If llm-judge, promptTemplate and model are required
      if (data.ruleType === "llm-judge") {
        return data.promptTemplate && data.model;
      }
      return true;
    },
    { message: "Prompt template and model are required for LLM-judge rules" }
  )
  .refine(
    (data) => {
      // If enum mode, enumValues must be provided and non-empty
      if (data.evaluationMode === "enum") {
        return data.enumValues && data.enumValues.length > 0;
      }
      return true;
    },
    { message: "Enum values required for enum evaluation mode" }
  )
  .refine(
    (data) => {
      // If code-based, pattern must be provided
      if (data.ruleType === "code-based") {
        return data.pattern && data.pattern.length > 0;
      }
      return true;
    },
    { message: "Pattern required for code-based rules" }
  );

export type CreateEvalRule = z.infer<typeof createEvalRuleSchema>;

export const updateEvalRuleSchema = createEvalRuleSchema.partial();

export type UpdateEvalRule = z.infer<typeof updateEvalRuleSchema>;

// ============================================================================
// Eval Datasets
// ============================================================================

export const difficultyValues = ["easy", "hard"] as const;

export const evalDatasetItemSchema = z.object({
  difficulty: z.enum(difficultyValues),
  question: z.string().min(1, "Question is required"),
  answer: z.string().min(1, "Answer is required"),
  custom: z.string().optional(),
});

export type EvalDatasetItem = z.infer<typeof evalDatasetItemSchema>;

export const evalDatasetSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  items: z.array(evalDatasetItemSchema),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type EvalDataset = z.infer<typeof evalDatasetSchema>;

export const createEvalDatasetSchema = z.object({
  name: z.string().min(1, "Name is required").max(255),
  description: z.string().optional(),
  items: z.array(evalDatasetItemSchema).min(1, "At least one item is required"),
});

export type CreateEvalDataset = z.infer<typeof createEvalDatasetSchema>;

export const updateEvalDatasetSchema = createEvalDatasetSchema.partial();

export type UpdateEvalDataset = z.infer<typeof updateEvalDatasetSchema>;

// ============================================================================
// Eval Runs
// ============================================================================

export const evalRunStatusValues = [
  "pending",
  "running",
  "completed",
  "failed",
] as const;

export const evalRunSchema = z.object({
  id: z.string(),
  name: z.string().nullable(),
  datasetId: z.string(),
  ruleIds: z.array(z.string()),
  targetModel: z.string(),
  status: z.enum(evalRunStatusValues),
  totalItems: z.number(),
  completedItems: z.number(),
  successCount: z.number(),
  failureCount: z.number(),
  averageScore: z.number().nullable(),
  totalDuration: z.number().nullable(),
  totalTokensConsumed: z.number().nullable(),
  createdAt: z.string(),
  completedAt: z.string().nullable(),
});

export type EvalRun = z.infer<typeof evalRunSchema>;

export const createEvalRunSchema = z.object({
  name: z.string().optional(),
  datasetId: z.string().min(1, "Dataset is required"),
  ruleIds: z.array(z.string()).min(1, "At least one rule is required"),
  targetModel: z.string().min(1, "Target model is required"),
});

export type CreateEvalRun = z.infer<typeof createEvalRunSchema>;

// ============================================================================
// Eval Results
// ============================================================================

export const evalResultStatusValues = [
  "pending",
  "success",
  "failure",
  "error",
] as const;

export const evalResultSchema = z.object({
  id: z.string(),
  runId: z.string(),
  ruleId: z.string(),
  ruleName: z.string().nullable(),
  evaluationMode: z.enum(evaluationModeValues).nullable(),
  itemIndex: z.number(),
  difficulty: z.string(),
  question: z.string(),
  expectedAnswer: z.string(),
  actualOutput: z.string().nullable(),
  score: z.number().nullable(),
  enumValue: z.string().nullable(),
  reason: z.string().nullable(),
  status: z.enum(evalResultStatusValues),
  timeToFirstToken: z.number().nullable(),
  generationDuration: z.number().nullable(),
  evaluationDuration: z.number().nullable(),
  generationTokens: z.number().nullable(),
  evaluationTokens: z.number().nullable(),
  errorMessage: z.string().nullable(),
  humanLabel: z.string().nullable(),
  humanLabelType: z.enum(humanLabelTypeValues).nullable(),
  humanLabeledAt: z.string().nullable(),
  humanLabeledBy: z.string().nullable(),
  createdAt: z.string(),
});

export type EvalResult = z.infer<typeof evalResultSchema>;

export const updateHumanLabelSchema = z.object({
  humanLabel: z.string().min(1, "Label is required"),
  humanLabelType: z.enum(humanLabelTypeValues),
});

export type UpdateHumanLabel = z.infer<typeof updateHumanLabelSchema>;

// ============================================================================
// Search Params
// ============================================================================

export const evalRulesSearchParamsSchema = z.object({
  page: z.coerce.number().catch(1),
  pageSize: z.coerce.number().catch(SEARCH.DEFAULT_PAGE_SIZE),
  search: z.string().optional(),
  isActive: z.enum(["true", "false"]).optional(),
});

export type EvalRulesSearchParams = z.infer<typeof evalRulesSearchParamsSchema>;

export const evalDatasetsSearchParamsSchema = z.object({
  page: z.coerce.number().catch(1),
  pageSize: z.coerce.number().catch(SEARCH.DEFAULT_PAGE_SIZE),
  search: z.string().optional(),
});

export type EvalDatasetsSearchParams = z.infer<
  typeof evalDatasetsSearchParamsSchema
>;

export const evalRunsSearchParamsSchema = z.object({
  page: z.coerce.number().catch(1),
  pageSize: z.coerce.number().catch(SEARCH.DEFAULT_PAGE_SIZE),
  status: z.enum(evalRunStatusValues).optional(),
  datasetId: z.string().optional(),
  ruleId: z.string().optional(),
});

export type EvalRunsSearchParams = z.infer<typeof evalRunsSearchParamsSchema>;

export const evalResultsSearchParamsSchema = z.object({
  page: z.coerce.number().catch(1),
  pageSize: z.coerce.number().catch(SEARCH.DEFAULT_PAGE_SIZE),
  runId: z.string().optional(),
  status: z.enum(evalResultStatusValues).optional(),
  difficulty: z.enum(difficultyValues).optional(),
});

export type EvalResultsSearchParams = z.infer<
  typeof evalResultsSearchParamsSchema
>;

// ============================================================================
// API Response Schemas
// ============================================================================

export const evalRulesResponseSchema = z.object({
  rules: z.array(evalRuleSchema),
  total: z.number(),
  page: z.number(),
  pageSize: z.number(),
  pageCount: z.number(),
});

export type EvalRulesResponse = z.infer<typeof evalRulesResponseSchema>;

export const evalDatasetsResponseSchema = z.object({
  datasets: z.array(evalDatasetSchema),
  total: z.number(),
  page: z.number(),
  pageSize: z.number(),
  pageCount: z.number(),
});

export type EvalDatasetsResponse = z.infer<typeof evalDatasetsResponseSchema>;

export const evalRunsResponseSchema = z.object({
  runs: z.array(evalRunSchema),
  total: z.number(),
  page: z.number(),
  pageSize: z.number(),
  pageCount: z.number(),
});

export type EvalRunsResponse = z.infer<typeof evalRunsResponseSchema>;

export const evalResultsResponseSchema = z.object({
  results: z.array(evalResultSchema),
  run: evalRunSchema,
  total: z.number(),
  page: z.number(),
  pageSize: z.number(),
  pageCount: z.number(),
});

export type EvalResultsResponse = z.infer<typeof evalResultsResponseSchema>;
