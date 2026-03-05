import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

import { getEvalRunById } from "@/server/data-access";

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
  } catch {
    return NextResponse.json({ error: "Failed to fetch run" }, { status: 500 });
  }
}
