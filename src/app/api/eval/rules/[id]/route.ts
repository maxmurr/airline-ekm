import type { NextRequest } from "next/server";
import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";

import { CACHE_TAGS } from "@/lib/constants";
import {
  deleteEvalRule,
  getEvalRuleById,
  updateEvalRule,
} from "@/server/data-access";

const enumValueItemSchema = z.object({
  value: z.string(),
  isPass: z.boolean(),
});

const updateEvalRuleSchema = z.object({
  name: z.string().min(1).optional(),
  description: z.string().optional(),
  ruleType: z.string().optional(),
  evaluationMode: z.string().min(1).optional(),
  promptTemplate: z.string().optional(),
  model: z.string().optional(),
  threshold: z.number().min(0).max(1).optional(),
  enumValues: z.array(enumValueItemSchema).optional(),
  pattern: z.string().optional(),
  isActive: z.boolean().optional(),
});

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function GET(request: NextRequest, { params }: RouteParams) {
  const { id } = await params;
  try {
    const rule = await getEvalRuleById(id);

    if (!rule) {
      return NextResponse.json({ error: "Rule not found" }, { status: 404 });
    }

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
  } catch {
    return NextResponse.json(
      { error: "Failed to fetch rule" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest, { params }: RouteParams) {
  try {
    const { id } = await params;
    const existingRule = await getEvalRuleById(id);

    if (!existingRule) {
      return NextResponse.json({ error: "Rule not found" }, { status: 404 });
    }

    const body = await request.json();
    const validatedData = updateEvalRuleSchema.parse(body);

    const rule = await updateEvalRule(id, validatedData);

    if (!rule) {
      return NextResponse.json(
        { error: "Failed to update rule" },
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
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Invalid request data", details: err.format() },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { error: "Failed to update rule" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest, { params }: RouteParams) {
  try {
    const { id } = await params;
    const existingRule = await getEvalRuleById(id);

    if (!existingRule) {
      return NextResponse.json({ error: "Rule not found" }, { status: 404 });
    }

    await deleteEvalRule(id);

    revalidateTag(CACHE_TAGS.EVAL_RULES as string, { expire: 0 });

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json(
      { error: "Failed to delete rule" },
      { status: 500 }
    );
  }
}
