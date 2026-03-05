import "server-only";

import type {
  EvalDatasetsResponse,
  EvalResultsResponse,
  EvalRule,
  EvalRulesResponse,
  EvalRunsResponse,
} from "@/lib/validations/eval";
import { cacheLife, cacheTag } from "next/cache";

import { CACHE_TAGS } from "@/lib/constants";
import {
  getEvalDatasetsCount,
  getEvalDatasetsList,
  getEvalResultsCount,
  getEvalResultsList,
  getEvalRulesCount,
  getEvalRulesList,
  getEvalRunById,
  getEvalRunsCount,
  getEvalRunsList,
} from "@/server/data-access";

// ============================================================================
// Rules
// ============================================================================

interface GetEvalRulesOptions {
  page?: number;
  pageSize?: number;
  search?: string;
  isActive?: boolean;
}

export async function getEvalRules(
  options: GetEvalRulesOptions = {}
): Promise<EvalRulesResponse> {
  "use cache";
  cacheLife("minutes");
  cacheTag(CACHE_TAGS.EVAL_RULES as string);

  const { page = 1, pageSize = 20, search, isActive } = options;
  const filters = { search, isActive };

  const [total, rules] = await Promise.all([
    getEvalRulesCount(filters),
    getEvalRulesList({ filters, pagination: { page, pageSize } }),
  ]);

  const pageCount = Math.ceil(total / pageSize);

  return {
    rules: rules.map(
      (rule): EvalRule => ({
        id: rule.id,
        name: rule.name,
        description: rule.description,
        ruleType: rule.ruleType as EvalRule["ruleType"],
        evaluationMode: rule.evaluationMode as EvalRule["evaluationMode"],
        promptTemplate: rule.promptTemplate,
        model: rule.model,
        threshold: rule.threshold,
        enumValues: rule.enumValues,
        pattern: rule.pattern,
        isActive: rule.isActive,
        createdAt: rule.createdAt.toISOString(),
        updatedAt: rule.updatedAt.toISOString(),
      })
    ),
    total,
    page,
    pageSize,
    pageCount,
  };
}

// ============================================================================
// Datasets
// ============================================================================

interface GetEvalDatasetsOptions {
  page?: number;
  pageSize?: number;
  search?: string;
}

export async function getEvalDatasets(
  options: GetEvalDatasetsOptions = {}
): Promise<EvalDatasetsResponse> {
  "use cache";
  cacheLife("minutes");
  cacheTag(CACHE_TAGS.EVAL_DATASETS as string);

  const { page = 1, pageSize = 20, search } = options;
  const filters = { search };

  const [total, datasets] = await Promise.all([
    getEvalDatasetsCount(filters),
    getEvalDatasetsList({ filters, pagination: { page, pageSize } }),
  ]);

  const pageCount = Math.ceil(total / pageSize);

  return {
    datasets: datasets.map((dataset) => ({
      id: dataset.id,
      name: dataset.name,
      description: dataset.description,
      items: dataset.items,
      createdAt: dataset.createdAt.toISOString(),
      updatedAt: dataset.updatedAt.toISOString(),
    })),
    total,
    page,
    pageSize,
    pageCount,
  };
}

// ============================================================================
// Runs
// ============================================================================

interface GetEvalRunsOptions {
  page?: number;
  pageSize?: number;
  status?: string;
  datasetId?: string;
  ruleId?: string;
}

export async function getEvalRuns(
  options: GetEvalRunsOptions = {}
): Promise<EvalRunsResponse> {
  "use cache";
  cacheLife("minutes");
  cacheTag(CACHE_TAGS.EVAL_RUNS as string);

  const { page = 1, pageSize = 20, status, datasetId, ruleId } = options;
  const filters = { status, datasetId, ruleId };

  const [total, runs] = await Promise.all([
    getEvalRunsCount(filters),
    getEvalRunsList({ filters, pagination: { page, pageSize } }),
  ]);

  const pageCount = Math.ceil(total / pageSize);

  return {
    runs: runs.map((run) => ({
      id: run.id,
      name: run.name,
      datasetId: run.datasetId,
      ruleIds: run.ruleIds,
      targetModel: run.targetModel,
      status: run.status as "pending" | "running" | "completed" | "failed",
      totalItems: run.totalItems,
      completedItems: run.completedItems,
      successCount: run.successCount,
      failureCount: run.failureCount,
      averageScore: run.averageScore,
      totalDuration: run.totalDuration,
      totalTokensConsumed: run.totalTokensConsumed,
      createdAt: run.createdAt.toISOString(),
      completedAt: run.completedAt?.toISOString() ?? null,
    })),
    total,
    page,
    pageSize,
    pageCount,
  };
}

// ============================================================================
// Results
// ============================================================================

interface GetEvalResultsOptions {
  runId: string;
  page?: number;
  pageSize?: number;
  status?: string;
  difficulty?: string;
}

export async function getEvalResults(
  options: GetEvalResultsOptions
): Promise<EvalResultsResponse | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag(CACHE_TAGS.EVAL_RESULTS as string);

  const { runId, page = 1, pageSize = 20, status, difficulty } = options;

  const run = await getEvalRunById(runId);
  if (!run) return null;

  const filters = { runId, status, difficulty };

  const [total, results] = await Promise.all([
    getEvalResultsCount(filters),
    getEvalResultsList({ filters, pagination: { page, pageSize } }),
  ]);

  const pageCount = Math.ceil(total / pageSize);

  return {
    results: results.map((result) => ({
      id: result.id,
      runId: result.runId,
      ruleId: result.ruleId,
      ruleName: result.ruleName,
      evaluationMode: result.evaluationMode as
        | "score"
        | "enum"
        | "contain"
        | "match"
        | "regex"
        | null,
      itemIndex: result.itemIndex,
      difficulty: result.difficulty,
      question: result.question,
      expectedAnswer: result.expectedAnswer,
      actualOutput: result.actualOutput,
      score: result.score,
      enumValue: result.enumValue,
      reason: result.reason,
      status: result.status as "pending" | "success" | "failure" | "error",
      timeToFirstToken: result.timeToFirstToken,
      generationDuration: result.generationDuration,
      evaluationDuration: result.evaluationDuration,
      generationTokens: result.generationTokens,
      evaluationTokens: result.evaluationTokens,
      errorMessage: result.errorMessage,
      humanLabel: result.humanLabel,
      humanLabelType: result.humanLabelType as
        | "score"
        | "enum"
        | "pass_fail"
        | null,
      humanLabeledAt: result.humanLabeledAt?.toISOString() ?? null,
      humanLabeledBy: result.humanLabeledBy,
      createdAt: result.createdAt.toISOString(),
    })),
    run: {
      id: run.id,
      name: run.name,
      datasetId: run.datasetId,
      ruleIds: run.ruleIds,
      targetModel: run.targetModel,
      status: run.status as "pending" | "running" | "completed" | "failed",
      totalItems: run.totalItems,
      completedItems: run.completedItems,
      successCount: run.successCount,
      failureCount: run.failureCount,
      averageScore: run.averageScore,
      totalDuration: run.totalDuration,
      totalTokensConsumed: run.totalTokensConsumed,
      createdAt: run.createdAt.toISOString(),
      completedAt: run.completedAt?.toISOString() ?? null,
    },
    total,
    page,
    pageSize,
    pageCount,
  };
}
