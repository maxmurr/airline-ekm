import type { EvalDatasetItem } from "@/server/db/schema";
import { revalidateTag } from "next/cache";
import { eq } from "drizzle-orm";

import type {
  EvalDatasetConfig,
  EvalItemResult,
  EvalProgressCallback,
  EvalRuleConfig,
  EvalRunConfig,
  EvalRunSummary,
} from "./types";
import { CACHE_TAGS } from "@/lib/constants";
import { createAirlineAgent } from "@/server/ai/agents/airline";
import { db } from "@/server/db";
import {
  evalDatasets,
  evalResults,
  evalRules,
  evalRuns,
} from "@/server/db/schema";
import { logger } from "@/server/logger";
import { evaluateCodeBased, evaluateEnumBased } from "./code-evaluator";
import { scoreWithLLM } from "./scorer";

/**
 * Load rule configuration from database
 */
async function loadRule(ruleId: string): Promise<EvalRuleConfig> {
  const rule = await db.query.evalRules.findFirst({
    where: eq(evalRules.id, ruleId),
  });

  if (!rule) {
    throw new Error(`Rule not found: ${ruleId}`);
  }

  return {
    id: rule.id,
    name: rule.name,
    ruleType: rule.ruleType as "llm-judge" | "code-based",
    evaluationMode: rule.evaluationMode as
      | "score"
      | "enum"
      | "contain"
      | "match"
      | "regex",
    promptTemplate: rule.promptTemplate,
    model: rule.model,
    threshold: rule.threshold,
    enumValues: rule.enumValues,
    pattern: rule.pattern,
  };
}

/**
 * Load multiple rules from database
 */
async function loadRules(ruleIds: string[]): Promise<EvalRuleConfig[]> {
  const rules = await Promise.all(ruleIds.map((id) => loadRule(id)));
  return rules;
}

/**
 * Load dataset configuration from database
 */
async function loadDataset(datasetId: string): Promise<EvalDatasetConfig> {
  const dataset = await db.query.evalDatasets.findFirst({
    where: eq(evalDatasets.id, datasetId),
  });

  if (!dataset) {
    throw new Error(`Dataset not found: ${datasetId}`);
  }

  return {
    id: dataset.id,
    name: dataset.name,
    items: dataset.items,
  };
}

/**
 * Generate response from the RAG chat system being evaluated
 */
async function generateTargetResponse(
  model: string,
  question: string
): Promise<{
  text: string;
  duration: number;
  timeToFirstToken?: number;
  tokens: number;
}> {
  const startTime = Date.now();
  let timeToFirstToken: number | undefined = undefined;
  let totalInputTokens = 0;
  let totalOutputTokens = 0;
  let firstChunkReceived = false;

  // Create the RAG agent
  const agent = createAirlineAgent({
    onFinish: ({ totalUsage }) => {
      timeToFirstToken = Date.now() - startTime;
      totalInputTokens = totalUsage.inputTokens ?? 0;
      totalOutputTokens = totalUsage.outputTokens ?? 0;
    },
  });

  // Stream response from the agent
  const result = await agent.stream({
    messages: [
      {
        role: "user",
        content: question,
      },
    ],
  });

  // Consume the stream and collect the full text
  let fullText = "";
  for await (const chunk of result.textStream) {
    if (!firstChunkReceived) {
      timeToFirstToken = Date.now() - startTime;
      firstChunkReceived = true;
    }
    fullText += chunk;
  }

  const duration = Date.now() - startTime;

  // Calculate total tokens
  const tokens = totalInputTokens + totalOutputTokens;

  return {
    text: fullText,
    duration,
    timeToFirstToken,
    tokens,
  };
}

/**
 * Evaluate a generated output with a single rule
 */
async function evaluateWithRule(
  item: EvalDatasetItem,
  itemIndex: number,
  rule: EvalRuleConfig,
  generatedOutput: string,
  generationMetrics: {
    timeToFirstToken?: number;
    duration: number;
    tokens: number;
  }
): Promise<EvalItemResult> {
  try {
    // Handle code-based evaluation
    if (rule.ruleType === "code-based") {
      if (!rule.pattern) {
        throw new Error("Pattern is required for code-based rules");
      }

      const evalStartTime = Date.now();
      const codeResult = evaluateCodeBased({
        actualOutput: generatedOutput,
        expectedAnswer: item.answer,
        mode: rule.evaluationMode as "contain" | "match" | "regex",
        pattern: rule.pattern,
      });
      const evalDuration = Date.now() - evalStartTime;

      const isSuccess = codeResult.score >= rule.threshold;

      return {
        itemIndex,
        item,
        ruleId: rule.id,
        actualOutput: generatedOutput,
        score: codeResult.score,
        reason: codeResult.reason,
        status: isSuccess ? "success" : "failure",
        metrics: {
          timeToFirstToken: generationMetrics.timeToFirstToken,
          generationDuration: generationMetrics.duration,
          evaluationDuration: evalDuration,
          generationTokens: generationMetrics.tokens,
          evaluationTokens: 0, // No tokens consumed for code-based evaluation
        },
      };
    }

    // Handle LLM-judge evaluation (enum mode)
    if (rule.ruleType === "llm-judge" && rule.evaluationMode === "enum") {
      if (!Array.isArray(rule.enumValues) || rule.enumValues?.length === 0) {
        throw new Error("Enum values are required for enum evaluation mode");
      }
      if (!rule.promptTemplate || !rule.model) {
        throw new Error(
          "Prompt template and model are required for LLM-judge rules"
        );
      }

      // Score the response using LLM evaluator
      const scoreResult = await scoreWithLLM(rule, {
        input: item.question,
        referenceOutput: item.answer,
        generatedOutput,
        custom: item.custom,
      });

      // For enum mode, score field from LLM contains the enum value (string)
      // and reason field contains the explanation
      const enumValue =
        typeof scoreResult.score === "string"
          ? scoreResult.score.trim()
          : String(scoreResult.score);

      // Validate that the enum value is in the allowed list and check isPass flag
      const enumResult = evaluateEnumBased(enumValue, rule.enumValues);

      // Status is "success" only if matched AND the matched value has isPass=true
      const isSuccess =
        enumResult.matched && (enumResult.matchedValue?.isPass ?? false);

      return {
        itemIndex,
        item,
        ruleId: rule.id,
        actualOutput: generatedOutput,
        score: null, // No numeric score for enum mode
        enumValue, // Store enum value directly
        reason: scoreResult.reason, // Store explanation only
        status: isSuccess ? "success" : "failure",
        metrics: {
          timeToFirstToken: generationMetrics.timeToFirstToken,
          generationDuration: generationMetrics.duration,
          evaluationDuration: scoreResult.duration,
          generationTokens: generationMetrics.tokens,
          evaluationTokens: scoreResult.tokensConsumed,
        },
      };
    }

    // Handle LLM-judge evaluation (score mode)
    if (rule.ruleType === "llm-judge" && rule.evaluationMode === "score") {
      if (!rule.promptTemplate || !rule.model) {
        throw new Error(
          "Prompt template and model are required for LLM-judge rules"
        );
      }

      // Score the response using the evaluator
      const scoreResult = await scoreWithLLM(rule, {
        input: item.question,
        referenceOutput: item.answer,
        generatedOutput,
        custom: item.custom,
      });

      // For score mode, score should be a number
      const numericScore =
        typeof scoreResult.score === "number"
          ? scoreResult.score
          : parseFloat(String(scoreResult.score));

      if (isNaN(numericScore)) {
        throw new Error(`Invalid numeric score: ${scoreResult.score}`);
      }

      const isSuccess = numericScore >= rule.threshold;

      return {
        itemIndex,
        item,
        ruleId: rule.id,
        actualOutput: generatedOutput,
        score: numericScore,
        reason: scoreResult.reason,
        status: isSuccess ? "success" : "failure",
        metrics: {
          timeToFirstToken: generationMetrics.timeToFirstToken,
          generationDuration: generationMetrics.duration,
          evaluationDuration: scoreResult.duration,
          generationTokens: generationMetrics.tokens,
          evaluationTokens: scoreResult.tokensConsumed,
        },
      };
    }

    throw new Error(
      `Unsupported rule type or evaluation mode: ${rule.ruleType} / ${rule.evaluationMode}`
    );
  } catch (error) {
    logger.error({
      event: "eval_rule_error",
      itemIndex,
      ruleId: rule.id,
      error: error instanceof Error ? error.message : "Unknown error",
    });

    return {
      itemIndex,
      item,
      ruleId: rule.id,
      actualOutput: generatedOutput,
      score: null,
      reason: null,
      status: "error",
      metrics: null,
      errorMessage: error instanceof Error ? error.message : "Unknown error",
    };
  }
}

/**
 * Check if any rule requires generated output
 */
function requiresGeneratedOutput(rules: EvalRuleConfig[]): boolean {
  return rules.some((rule) => {
    // Code-based rules always need generated output
    if (rule.ruleType === "code-based") return true;
    // LLM-judge rules need output if template uses it
    if (rule.ruleType === "llm-judge" && rule.promptTemplate) {
      return rule.promptTemplate.includes("{{generated_output}}");
    }
    return false;
  });
}

/**
 * Evaluate a single dataset item with all rules
 */
async function evaluateItem(
  item: EvalDatasetItem,
  itemIndex: number,
  rules: EvalRuleConfig[],
  targetModel: string
): Promise<EvalItemResult[]> {
  try {
    // Check if we need to generate output from the agent
    const needsGeneration = requiresGeneratedOutput(rules);

    let targetResponse: {
      text: string;
      duration: number;
      timeToFirstToken?: number;
      tokens: number;
    };

    if (needsGeneration) {
      // Generate response from target model once
      targetResponse = await generateTargetResponse(targetModel, item.question);
    } else {
      // Skip generation if no rule uses {{generated_output}}
      targetResponse = {
        text: "",
        duration: 0,
        timeToFirstToken: undefined,
        tokens: 0,
      };
    }

    // Evaluate with all rules in parallel
    const results = await Promise.all(
      rules.map((rule) =>
        evaluateWithRule(item, itemIndex, rule, targetResponse.text, {
          timeToFirstToken: targetResponse.timeToFirstToken,
          duration: targetResponse.duration,
          tokens: targetResponse.tokens,
        })
      )
    );

    return results;
  } catch (error) {
    logger.error({
      event: "eval_item_generation_error",
      itemIndex,
      error: error instanceof Error ? error.message : "Unknown error",
    });

    // Return error results for all rules
    return rules.map((rule) => ({
      itemIndex,
      item,
      ruleId: rule.id,
      actualOutput: null,
      score: null,
      reason: null,
      status: "error" as const,
      metrics: null,
      errorMessage: error instanceof Error ? error.message : "Unknown error",
    }));
  }
}

/**
 * Run an evaluation with the given configuration
 */
export async function runEvaluation(
  config: EvalRunConfig,
  callbacks?: EvalProgressCallback
): Promise<EvalRunSummary> {
  const runStartTime = Date.now();

  // Load rules and dataset
  const [rules, dataset] = await Promise.all([
    loadRules(config.ruleIds),
    loadDataset(config.datasetId),
  ]);

  logger.info({
    event: "eval_run_start",
    datasetId: config.datasetId,
    datasetName: dataset.name,
    ruleIds: config.ruleIds,
    ruleNames: rules.map((r) => r.name),
    targetModel: config.targetModel,
    totalItems: dataset.items.length,
  });

  // Create the run record
  const [run] = await db
    .insert(evalRuns)
    .values({
      name: config.runName,
      datasetId: config.datasetId,
      ruleIds: config.ruleIds,
      targetModel: config.targetModel,
      status: "running",
      totalItems: dataset.items.length,
    })
    .returning();

  if (!run) {
    throw new Error("Failed to create evaluation run");
  }

  const allResults: EvalItemResult[] = [];
  let successCount = 0;
  let failureCount = 0;
  let errorCount = 0;
  let totalTokens = 0;
  let totalScore = 0;
  let scoredCount = 0;

  // Evaluate each item sequentially
  for (let i = 0; i < dataset.items.length; i++) {
    const item = dataset.items[i];
    if (!item) continue;

    callbacks?.onItemStart?.(i, dataset.items.length);

    // Evaluate with all rules (returns array of results, one per rule)
    const itemResults = await evaluateItem(item, i, rules, config.targetModel);
    allResults.push(...itemResults);

    // Update counters for all rule evaluations
    for (const result of itemResults) {
      if (result.status === "success") {
        successCount++;
      } else if (result.status === "failure") {
        failureCount++;
      } else {
        errorCount++;
      }

      if (result.score !== null) {
        totalScore += result.score;
        scoredCount++;
      }

      if (result.metrics) {
        totalTokens +=
          result.metrics.generationTokens + result.metrics.evaluationTokens;
      }

      // Save each rule result to database
      await db.insert(evalResults).values({
        runId: run.id,
        ruleId: result.ruleId,
        itemIndex: i,
        difficulty: item.difficulty,
        question: item.question,
        expectedAnswer: item.answer,
        actualOutput: result.actualOutput,
        score: result.score,
        enumValue: result.enumValue,
        reason: result.reason,
        status: result.status,
        timeToFirstToken: result.metrics?.timeToFirstToken,
        generationDuration: result.metrics?.generationDuration,
        evaluationDuration: result.metrics?.evaluationDuration,
        generationTokens: result.metrics?.generationTokens,
        evaluationTokens: result.metrics?.evaluationTokens,
        errorMessage: result.errorMessage,
      });
    }

    // Update run progress
    await db
      .update(evalRuns)
      .set({
        completedItems: i + 1,
        successCount,
        failureCount,
      })
      .where(eq(evalRuns.id, run.id));

    // Call progress callback with first result (for backward compatibility)
    if (itemResults[0]) {
      callbacks?.onItemComplete?.(itemResults[0], i + 1, dataset.items.length);
    }
  }

  const totalDuration = Date.now() - runStartTime;
  const averageScore = scoredCount > 0 ? totalScore / scoredCount : null;

  // Finalize the run record
  await db
    .update(evalRuns)
    .set({
      status: "completed",
      completedItems: dataset.items.length,
      successCount,
      failureCount,
      averageScore,
      totalDuration,
      totalTokensConsumed: totalTokens,
      completedAt: new Date(),
    })
    .where(eq(evalRuns.id, run.id));

  // Clear cache for runs and results
  revalidateTag(CACHE_TAGS.EVAL_RUNS as string, { expire: 0 });
  revalidateTag(CACHE_TAGS.EVAL_RESULTS as string, { expire: 0 });

  const summary: EvalRunSummary = {
    runId: run.id,
    totalItems: dataset.items.length,
    completedItems: dataset.items.length,
    successCount,
    failureCount,
    errorCount,
    averageScore,
    totalDuration,
    totalTokensConsumed: totalTokens,
  };

  logger.info({
    event: "eval_run_complete",
    ...summary,
  });

  callbacks?.onRunComplete?.(summary);

  return summary;
}

/**
 * Get evaluation results for a specific run
 */
export async function getEvalRunResults(runId: string) {
  const run = await db.query.evalRuns.findFirst({
    where: eq(evalRuns.id, runId),
  });

  if (!run) {
    throw new Error(`Run not found: ${runId}`);
  }

  const results = await db.query.evalResults.findMany({
    where: eq(evalResults.runId, runId),
    orderBy: (table, { asc }) => [asc(table.itemIndex)],
  });

  return { run, results };
}
