import type { EvalDatasetItem } from "@/server/db/schema";
import { and, count, desc, eq, ilike, or, sql } from "drizzle-orm";

import { db } from "@/server/db";
import {
  evalDatasets,
  evalResults,
  evalRules,
  evalRuns,
} from "@/server/db/schema";

// ============================================================================
// Eval Rules
// ============================================================================

export interface EvalRuleFilters {
  search?: string;
  isActive?: boolean;
}

export interface EvalRulePagination {
  page: number;
  pageSize: number;
}

export async function getEvalRulesCount(filters: EvalRuleFilters = {}) {
  const conditions = [];

  if (filters.search) {
    conditions.push(
      or(
        ilike(evalRules.name, `%${filters.search}%`),
        ilike(evalRules.description, `%${filters.search}%`)
      )
    );
  }

  if (filters.isActive !== undefined) {
    conditions.push(eq(evalRules.isActive, filters.isActive));
  }

  const [result] = await db
    .select({ count: count() })
    .from(evalRules)
    .where(conditions.length > 0 ? and(...conditions) : undefined);

  return result?.count ?? 0;
}

export async function getEvalRulesList(options: {
  filters?: EvalRuleFilters;
  pagination?: EvalRulePagination;
}) {
  const { filters = {}, pagination } = options;
  const conditions = [];

  if (filters.search) {
    conditions.push(
      or(
        ilike(evalRules.name, `%${filters.search}%`),
        ilike(evalRules.description, `%${filters.search}%`)
      )
    );
  }

  if (filters.isActive !== undefined) {
    conditions.push(eq(evalRules.isActive, filters.isActive));
  }

  const query = db
    .select()
    .from(evalRules)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(evalRules.createdAt));

  if (pagination) {
    const offset = (pagination.page - 1) * pagination.pageSize;
    return query.limit(pagination.pageSize).offset(offset);
  }

  return query;
}

export async function getEvalRuleById(id: string) {
  return db.query.evalRules.findFirst({
    where: eq(evalRules.id, id),
  });
}

export async function createEvalRule(data: {
  name: string;
  description?: string;
  ruleType?: string;
  evaluationMode: string;
  promptTemplate?: string;
  model?: string;
  threshold?: number;
  enumValues?: Array<{ value: string; isPass: boolean }>;
  pattern?: string;
  isActive?: boolean;
}) {
  const [rule] = await db
    .insert(evalRules)
    .values({
      name: data.name,
      description: data.description ?? null,
      ruleType: data.ruleType ?? "llm-judge",
      evaluationMode: data.evaluationMode,
      promptTemplate: data.promptTemplate ?? null,
      model: data.model ?? null,
      threshold: data.threshold ?? 0.7,
      enumValues: data.enumValues ?? null,
      pattern: data.pattern ?? null,
      isActive: data.isActive ?? true,
    })
    .returning();

  return rule;
}

export async function updateEvalRule(
  id: string,
  data: Partial<{
    name: string;
    description: string;
    ruleType: string;
    evaluationMode: string;
    promptTemplate: string;
    model: string;
    threshold: number;
    enumValues: Array<{ value: string; isPass: boolean }>;
    pattern: string;
    isActive: boolean;
  }>
) {
  const [rule] = await db
    .update(evalRules)
    .set({
      ...data,
      updatedAt: new Date(),
    })
    .where(eq(evalRules.id, id))
    .returning();

  return rule;
}

export async function deleteEvalRule(id: string) {
  const [rule] = await db
    .delete(evalRules)
    .where(eq(evalRules.id, id))
    .returning();

  return rule;
}

// ============================================================================
// Eval Datasets
// ============================================================================

export interface EvalDatasetFilters {
  search?: string;
}

export interface EvalDatasetPagination {
  page: number;
  pageSize: number;
}

export async function getEvalDatasetsCount(filters: EvalDatasetFilters = {}) {
  const conditions = [];

  if (filters.search) {
    conditions.push(
      or(
        ilike(evalDatasets.name, `%${filters.search}%`),
        ilike(evalDatasets.description, `%${filters.search}%`)
      )
    );
  }

  const [result] = await db
    .select({ count: count() })
    .from(evalDatasets)
    .where(conditions.length > 0 ? and(...conditions) : undefined);

  return result?.count ?? 0;
}

export async function getEvalDatasetsList(options: {
  filters?: EvalDatasetFilters;
  pagination?: EvalDatasetPagination;
}) {
  const { filters = {}, pagination } = options;
  const conditions = [];

  if (filters.search) {
    conditions.push(
      or(
        ilike(evalDatasets.name, `%${filters.search}%`),
        ilike(evalDatasets.description, `%${filters.search}%`)
      )
    );
  }

  const query = db
    .select()
    .from(evalDatasets)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(evalDatasets.createdAt));

  if (pagination) {
    const offset = (pagination.page - 1) * pagination.pageSize;
    return query.limit(pagination.pageSize).offset(offset);
  }

  return query;
}

export async function getEvalDatasetById(id: string) {
  return db.query.evalDatasets.findFirst({
    where: eq(evalDatasets.id, id),
  });
}

export async function createEvalDataset(data: {
  name: string;
  description?: string;
  items: EvalDatasetItem[];
}) {
  const [dataset] = await db
    .insert(evalDatasets)
    .values({
      name: data.name,
      description: data.description ?? null,
      items: data.items,
    })
    .returning();

  return dataset;
}

export async function updateEvalDataset(
  id: string,
  data: Partial<{
    name: string;
    description: string;
    items: EvalDatasetItem[];
  }>
) {
  const [dataset] = await db
    .update(evalDatasets)
    .set({
      ...data,
      updatedAt: new Date(),
    })
    .where(eq(evalDatasets.id, id))
    .returning();

  return dataset;
}

export async function deleteEvalDataset(id: string) {
  const [dataset] = await db
    .delete(evalDatasets)
    .where(eq(evalDatasets.id, id))
    .returning();

  return dataset;
}

// ============================================================================
// Eval Runs
// ============================================================================

export interface EvalRunFilters {
  status?: string;
  datasetId?: string;
}

export interface EvalRunPagination {
  page: number;
  pageSize: number;
}

export async function getEvalRunsCount(filters: EvalRunFilters = {}) {
  const conditions = [];

  if (filters.status) {
    conditions.push(eq(evalRuns.status, filters.status));
  }

  if (filters.datasetId) {
    conditions.push(eq(evalRuns.datasetId, filters.datasetId));
  }

  const [result] = await db
    .select({ count: count() })
    .from(evalRuns)
    .where(conditions.length > 0 ? and(...conditions) : undefined);

  return result?.count ?? 0;
}

export async function getEvalRunsList(options: {
  filters?: EvalRunFilters;
  pagination?: EvalRunPagination;
}) {
  const { filters = {}, pagination } = options;
  const conditions = [];

  if (filters.status) {
    conditions.push(eq(evalRuns.status, filters.status));
  }

  if (filters.datasetId) {
    conditions.push(eq(evalRuns.datasetId, filters.datasetId));
  }

  const query = db
    .select()
    .from(evalRuns)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(evalRuns.createdAt));

  if (pagination) {
    const offset = (pagination.page - 1) * pagination.pageSize;
    return query.limit(pagination.pageSize).offset(offset);
  }

  return query;
}

export async function getEvalRunById(id: string) {
  return db.query.evalRuns.findFirst({
    where: eq(evalRuns.id, id),
  });
}

// ============================================================================
// Eval Results
// ============================================================================

export interface EvalResultFilters {
  runId?: string;
  status?: string;
  difficulty?: string;
}

export interface EvalResultPagination {
  page: number;
  pageSize: number;
}

export async function getEvalResultsCount(filters: EvalResultFilters = {}) {
  const conditions = [];

  if (filters.runId) {
    conditions.push(eq(evalResults.runId, filters.runId));
  }

  if (filters.status) {
    conditions.push(eq(evalResults.status, filters.status));
  }

  if (filters.difficulty) {
    conditions.push(eq(evalResults.difficulty, filters.difficulty));
  }

  const [result] = await db
    .select({ count: count() })
    .from(evalResults)
    .where(conditions.length > 0 ? and(...conditions) : undefined);

  return result?.count ?? 0;
}

export async function getEvalResultsList(options: {
  filters?: EvalResultFilters;
  pagination?: EvalResultPagination;
}) {
  const { filters = {}, pagination } = options;
  const conditions = [];

  if (filters.runId) {
    conditions.push(eq(evalResults.runId, filters.runId));
  }

  if (filters.status) {
    conditions.push(eq(evalResults.status, filters.status));
  }

  if (filters.difficulty) {
    conditions.push(eq(evalResults.difficulty, filters.difficulty));
  }

  const query = db
    .select({
      id: evalResults.id,
      runId: evalResults.runId,
      ruleId: evalResults.ruleId,
      ruleName: evalRules.name,
      evaluationMode: evalRules.evaluationMode,
      itemIndex: evalResults.itemIndex,
      difficulty: evalResults.difficulty,
      question: evalResults.question,
      expectedAnswer: evalResults.expectedAnswer,
      actualOutput: evalResults.actualOutput,
      score: evalResults.score,
      enumValue: evalResults.enumValue,
      reason: evalResults.reason,
      status: evalResults.status,
      timeToFirstToken: evalResults.timeToFirstToken,
      generationDuration: evalResults.generationDuration,
      evaluationDuration: evalResults.evaluationDuration,
      generationTokens: evalResults.generationTokens,
      evaluationTokens: evalResults.evaluationTokens,
      errorMessage: evalResults.errorMessage,
      humanLabel: evalResults.humanLabel,
      humanLabelType: evalResults.humanLabelType,
      humanLabeledAt: evalResults.humanLabeledAt,
      humanLabeledBy: evalResults.humanLabeledBy,
      createdAt: evalResults.createdAt,
    })
    .from(evalResults)
    .leftJoin(evalRules, eq(evalResults.ruleId, evalRules.id))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(sql`${evalResults.itemIndex} ASC`);

  if (pagination) {
    const offset = (pagination.page - 1) * pagination.pageSize;
    return query.limit(pagination.pageSize).offset(offset);
  }

  return query;
}
