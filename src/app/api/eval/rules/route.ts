import type { NextRequest } from "next/server";
import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";

import { CACHE_TAGS, SEARCH } from "@/lib/constants";
import {
  createEvalRule,
  getEvalRulesCount,
  getEvalRulesList,
} from "@/server/data-access";

const enumValueItemSchema = z.object({
  value: z.string(),
  isPass: z.boolean(),
});

const createEvalRuleSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  ruleType: z.string().default("llm-judge"),
  evaluationMode: z.string().min(1),
  promptTemplate: z.string().optional(),
  model: z.string().optional(),
  threshold: z.number().min(0).max(1).default(0.7),
  enumValues: z.array(enumValueItemSchema).optional(),
  pattern: z.string().optional(),
  isActive: z.boolean().default(true),
});

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  try {
    const page = Math.max(1, parseInt(searchParams.get("page") ?? "1", 10));
    const pageSize = Math.max(
      1,
      Math.min(
        100,
        parseInt(
          searchParams.get("pageSize") ?? String(SEARCH.DEFAULT_PAGE_SIZE),
          10
        )
      )
    );
    const search = searchParams.get("search")?.trim() ?? undefined;
    const isActiveParam = searchParams.get("isActive");
    const isActive =
      isActiveParam === "true"
        ? true
        : isActiveParam === "false"
          ? false
          : undefined;

    const filters = { search, isActive };

    const [total, rules] = await Promise.all([
      getEvalRulesCount(filters),
      getEvalRulesList({ filters, pagination: { page, pageSize } }),
    ]);

    const pageCount = Math.ceil(total / pageSize);

    return NextResponse.json({
      rules: rules.map((rule) => ({
        id: rule.id,
        name: rule.name,
        description: rule.description,
        ruleType: rule.ruleType,
        evaluationMode: rule.evaluationMode,
        promptTemplate: rule.promptTemplate,
        model: rule.model,
        threshold: rule.threshold,
        enumValues: rule.enumValues,
        pattern: rule.pattern,
        isActive: rule.isActive,
        createdAt: rule.createdAt.toISOString(),
        updatedAt: rule.updatedAt.toISOString(),
      })),
      total,
      page,
      pageSize,
      pageCount,
    });
  } catch {
    return NextResponse.json(
      { error: "Failed to fetch rules" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const validatedData = createEvalRuleSchema.parse(body);

    const rule = await createEvalRule(validatedData);

    if (!rule) {
      return NextResponse.json(
        { error: "Failed to create rule" },
        { status: 500 }
      );
    }

    revalidateTag(CACHE_TAGS.EVAL_RULES as string, { expire: 0 });

    return NextResponse.json({
      id: rule.id,
      name: rule.name,
      description: rule.description,
      ruleType: rule.ruleType,
      evaluationMode: rule.evaluationMode,
      promptTemplate: rule.promptTemplate,
      model: rule.model,
      threshold: rule.threshold,
      enumValues: rule.enumValues,
      pattern: rule.pattern,
      isActive: rule.isActive,
      createdAt: rule.createdAt.toISOString(),
      updatedAt: rule.updatedAt.toISOString(),
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Invalid request data", details: error.format() },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { error: "Failed to create rule" },
      { status: 500 }
    );
  }
}
