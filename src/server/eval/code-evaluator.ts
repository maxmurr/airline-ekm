import type { EnumValueItem } from "./types";
import { logger } from "@/server/logger";

interface CodeEvalInput {
  actualOutput: string;
  expectedAnswer: string;
  mode: "contain" | "match" | "regex";
  pattern: string;
}

interface CodeEvalResult {
  passed: boolean;
  reason: string;
  score: number;
}

interface EnumEvalResult {
  matched: boolean;
  matchedValue: EnumValueItem | null;
  reason: string;
}

/**
 * Evaluate output using code-based pattern matching
 * Supports three modes: contain (substring), match (exact), and regex (pattern)
 */
export function evaluateCodeBased(input: CodeEvalInput): CodeEvalResult {
  const { actualOutput, mode, pattern } = input;

  logger.debug({
    event: "code_eval_start",
    mode,
    pattern: pattern.slice(0, 100),
  });

  try {
    let passed = false;
    let reason = "";

    if (mode === "contain") {
      passed = actualOutput.includes(pattern);
      reason = passed
        ? `Output contains "${pattern}"`
        : `Output does not contain "${pattern}"`;
    } else if (mode === "match") {
      passed = actualOutput === pattern;
      reason = passed
        ? "Output matches exactly"
        : "Output does not match exactly";
    } else if (mode === "regex") {
      try {
        const regex = new RegExp(pattern);
        passed = regex.test(actualOutput);
        reason = passed
          ? `Output matches pattern /${pattern}/`
          : `Output does not match pattern /${pattern}/`;
      } catch (err) {
        logger.error({
          event: "code_eval_regex_error",
          pattern,
          error: err instanceof Error ? err.message : "Unknown error",
        });
        return {
          passed: false,
          reason: `Invalid regex pattern: ${err instanceof Error ? err.message : "Unknown error"}`,
          score: 0,
        };
      }
    } else {
      logger.error({
        event: "code_eval_invalid_mode",
        mode,
      });
      return {
        passed: false,
        reason: `Unknown evaluation mode: ${mode as string}`,
        score: 0,
      };
    }

    const score = passed ? 1.0 : 0.0;

    logger.debug({
      event: "code_eval_complete",
      mode,
      passed,
      score,
    });

    return {
      passed,
      reason,
      score,
    };
  } catch (error) {
    logger.error({
      event: "code_eval_error",
      mode,
      error: error instanceof Error ? error.message : "Unknown error",
    });

    return {
      passed: false,
      reason: `Evaluation error: ${error instanceof Error ? error.message : "Unknown error"}`,
      score: 0,
    };
  }
}

/**
 * Evaluate enum-based LLM output
 * Validates that the output matches one of the allowed enum values
 * Returns the matched enum item with its isPass flag
 */
export function evaluateEnumBased(
  actualOutput: string,
  enumValues: EnumValueItem[]
): EnumEvalResult {
  logger.debug({
    event: "enum_eval_start",
    enumValues: enumValues.map((e) => e.value),
  });

  // Try to extract enum value from the output (case-insensitive)
  const outputLower = actualOutput.toLowerCase().trim();
  const matchedItem = enumValues.find(
    (item) => outputLower === item.value.toLowerCase()
  );

  if (matchedItem) {
    logger.debug({
      event: "enum_eval_complete",
      matched: true,
      value: matchedItem.value,
      isPass: matchedItem.isPass,
    });

    return {
      matched: true,
      matchedValue: matchedItem,
      reason: `Output matches enum value: ${matchedItem.value}`,
    };
  }

  // Check if any enum value is contained in the output
  const containedItem = enumValues.find((item) =>
    outputLower.includes(item.value.toLowerCase())
  );

  if (containedItem) {
    logger.debug({
      event: "enum_eval_complete",
      matched: true,
      value: containedItem.value,
      isPass: containedItem.isPass,
      partial: true,
    });

    return {
      matched: true,
      matchedValue: containedItem,
      reason: `Output contains enum value: ${containedItem.value}`,
    };
  }

  logger.debug({
    event: "enum_eval_complete",
    matched: false,
  });

  return {
    matched: false,
    matchedValue: null,
    reason: `Output does not match any allowed values: ${enumValues.map((e) => e.value).join(", ")}`,
  };
}
