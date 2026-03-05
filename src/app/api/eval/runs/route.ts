import type { NextRequest } from "next/server";
import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";

import { CACHE_TAGS, SEARCH } from "@/lib/constants";
import {
  getEvalDatasetById,
  getEvalRuleById,
  getEvalRunsCount,
  getEvalRunsList,
} from "@/server/data-access";
import { runEvaluation } from "@/server/eval";
import { logger } from "@/server/logger";

const createEvalRunSchema = z.object({
  name: z.string().optional(),
  datasetId: z.string().min(1),
  ruleIds: z.array(z.string().min(1)).min(1),
  targetModel: z.string().min(1),
});

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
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
  const status = searchParams.get("status") ?? undefined;
  const datasetId = searchParams.get("datasetId") ?? undefined;
  const ruleId = searchParams.get("ruleId") ?? undefined;

  const filters = { status, datasetId, ruleId };

  try {
    const [total, runs] = await Promise.all([
      getEvalRunsCount(filters),
      getEvalRunsList({ filters, pagination: { page, pageSize } }),
    ]);

    const pageCount = Math.ceil(total / pageSize);

    return NextResponse.json({
      runs: runs.map((run) => ({
        id: run.id,
        name: run.name,
        datasetId: run.datasetId,
        ruleIds: run.ruleIds,
        targetModel: run.targetModel,
        status: run.status,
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
    });
  } catch {
    return NextResponse.json(
      { error: "Failed to fetch runs" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const validatedData = createEvalRunSchema.parse(body);

    // Validate dataset and rules exist
    const dataset = await getEvalDatasetById(validatedData.datasetId);

    if (!dataset) {
      return NextResponse.json({ error: "Dataset not found" }, { status: 400 });
    }

    // Validate all rules exist
    const rules = await Promise.all(
      validatedData.ruleIds.map((ruleId) => getEvalRuleById(ruleId))
    );

    const missingRules = rules.filter((r) => !r);
    if (missingRules.length > 0) {
      return NextResponse.json(
        { error: "One or more rules not found" },
        { status: 400 }
      );
    }

    logger.info({
      event: "eval_run_requested",
      datasetId: validatedData.datasetId,
      ruleIds: validatedData.ruleIds,
      targetModel: validatedData.targetModel,
    });

    // Run evaluation asynchronously
    // Note: In production, you might want to use a job queue
    const summaryPromise = runEvaluation({
      datasetId: validatedData.datasetId,
      ruleIds: validatedData.ruleIds,
      targetModel: validatedData.targetModel,
      runName: validatedData.name,
    });

    // Don't await - let it run in the background
    summaryPromise.catch((error) => {
      logger.error({
        event: "eval_run_failed",
        error: error instanceof Error ? error.message : "Unknown error",
      });
    });

    // Wait briefly to get the run ID
    await new Promise((resolve) => setTimeout(resolve, 100));

    // Get the latest run
    const runs = await getEvalRunsList({
      filters: { datasetId: validatedData.datasetId },
      pagination: { page: 1, pageSize: 1 },
    });

    const run = runs[0];

    if (!run) {
      return NextResponse.json(
        { error: "Failed to create evaluation run" },
        { status: 500 }
      );
    }

    revalidateTag(CACHE_TAGS.EVAL_RUNS as string, { expire: 0 });

    return NextResponse.json({
      id: run.id,
      name: run.name,
      datasetId: run.datasetId,
      ruleIds: run.ruleIds,
      targetModel: run.targetModel,
      status: run.status,
      totalItems: run.totalItems,
      completedItems: run.completedItems,
      successCount: run.successCount,
      failureCount: run.failureCount,
      averageScore: run.averageScore,
      totalDuration: run.totalDuration,
      totalTokensConsumed: run.totalTokensConsumed,
      createdAt: run.createdAt.toISOString(),
      completedAt: run.completedAt?.toISOString() ?? null,
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Invalid request data", details: error.format() },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { error: "Failed to create run" },
      { status: 500 }
    );
  }
}
