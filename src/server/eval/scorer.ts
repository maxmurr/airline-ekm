import { generateText } from "ai";

import type { EvalRuleConfig, EvalScoreResponse } from "./types";
import { openrouter } from "@/server/ai/provider";
import { logger } from "@/server/logger";

interface ScoreInput {
  input: string;
  referenceOutput: string;
  generatedOutput: string;
  custom?: string;
}

interface ScoreResult {
  score: number | string; // number for score mode, string for enum mode
  reason: string;
  duration: number;
  tokensConsumed: number;
}

/**
 * Replace template variables in the prompt template
 */
function interpolatePrompt(template: string, values: ScoreInput): string {
  return template
    .replace(/\{\{input\}\}/g, values.input)
    .replace(/\{\{reference_output\}\}/g, values.referenceOutput)
    .replace(/\{\{generated_output\}\}/g, values.generatedOutput)
    .replace(/\{\{custom\}\}/g, values.custom ?? "");
}

/**
 * Parse the JSON response from the evaluator LLM
 */
function parseScoreResponse(
  text: string,
  isEnumMode = false
): EvalScoreResponse {
  // Try to find JSON in the response
  const jsonMatch = /\{[\s\S]*"score"[\s\S]*"reason"[\s\S]*\}/.exec(text);
  if (!jsonMatch) {
    throw new Error(
      `Failed to find JSON in evaluator response: ${text.slice(0, 200)}`
    );
  }

  try {
    const parsed = JSON.parse(jsonMatch[0]) as EvalScoreResponse;

    // Validate score based on mode
    if (isEnumMode) {
      // For enum mode, score should be a string
      if (typeof parsed.score !== "string") {
        throw new Error(
          `Invalid enum score value (expected string): ${parsed.score}`
        );
      }
    } else {
      // For score mode, score should be a number between 0 and 1
      if (
        typeof parsed.score !== "number" ||
        parsed.score < 0 ||
        parsed.score > 1
      ) {
        throw new Error(`Invalid score value: ${parsed.score}`);
      }
    }

    if (typeof parsed.reason !== "string") {
      throw new Error(`Invalid reason value: ${parsed.reason as string}`);
    }

    return {
      score: parsed.score,
      reason: parsed.reason,
    };
  } catch (error) {
    throw new Error(
      `Failed to parse evaluator JSON: ${error instanceof Error ? error.message : "Unknown error"}`
    );
  }
}

/**
 * Score a generated output using an LLM evaluator with a custom prompt template
 */
export async function scoreWithLLM(
  rule: EvalRuleConfig,
  input: ScoreInput
): Promise<ScoreResult> {
  const startTime = Date.now();

  const prompt = interpolatePrompt(rule.promptTemplate ?? "", input);
  const isEnumMode = rule.evaluationMode === "enum";

  logger.debug({
    event: "eval_score_start",
    ruleId: rule.id,
    ruleName: rule.name,
    model: rule.model,
    evaluationMode: rule.evaluationMode,
  });

  try {
    const result = await generateText({
      model: openrouter(rule.model ?? ""),
      prompt,
    });

    const duration = Date.now() - startTime;
    const scoreResponse = parseScoreResponse(result.text, isEnumMode);

    const tokensConsumed =
      (result.usage.inputTokens ?? 0) + (result.usage.outputTokens ?? 0);

    logger.debug({
      event: "eval_score_complete",
      ruleId: rule.id,
      score: scoreResponse.score,
      duration,
      tokensConsumed,
    });

    return {
      score: scoreResponse.score,
      reason: scoreResponse.reason,
      duration,
      tokensConsumed,
    };
  } catch (error) {
    logger.error({
      event: "eval_score_error",
      ruleId: rule.id,
      error: error instanceof Error ? error.message : "Unknown error",
    });
    throw error;
  }
}
