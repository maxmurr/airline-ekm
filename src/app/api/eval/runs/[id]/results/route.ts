import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

import { SEARCH } from "@/lib/constants";
import {
  getEvalResultsCount,
  getEvalResultsList,
  getEvalRunById,
} from "@/server/data-access";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function GET(request: NextRequest, { params }: RouteParams) {
  const { id } = await params;
  try {
    const run = await getEvalRunById(id);

    if (!run) {
      return NextResponse.json({ error: "Run not found" }, { status: 404 });
    }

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
    const difficulty = searchParams.get("difficulty") ?? undefined;

    const filters = { runId: id, status, difficulty };

    const [total, results] = await Promise.all([
      getEvalResultsCount(filters),
      getEvalResultsList({ filters, pagination: { page, pageSize } }),
    ]);

    const pageCount = Math.ceil(total / pageSize);

    return NextResponse.json({
      results: results.map((result) => ({
        id: result.id,
        runId: result.runId,
        ruleId: result.ruleId,
        ruleName: result.ruleName,
        itemIndex: result.itemIndex,
        difficulty: result.difficulty,
        question: result.question,
        expectedAnswer: result.expectedAnswer,
        actualOutput: result.actualOutput,
        score: result.score,
        reason: result.reason,
        status: result.status,
        timeToFirstToken: result.timeToFirstToken,
        generationDuration: result.generationDuration,
        evaluationDuration: result.evaluationDuration,
        tokensConsumed:
          result.generationTokens && result.evaluationTokens
            ? result.generationTokens + result.evaluationTokens
            : (result.generationTokens ?? result.evaluationTokens ?? null),
        generationTokens: result.generationTokens,
        evaluationTokens: result.evaluationTokens,
        errorMessage: result.errorMessage,
        createdAt: result.createdAt.toISOString(),
      })),
      run: {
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
      },
      total,
      page,
      pageSize,
      pageCount,
    });
  } catch {
    return NextResponse.json(
      { error: "Failed to fetch results" },
      { status: 500 }
    );
  }
}
