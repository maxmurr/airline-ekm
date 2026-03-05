import { NextResponse } from "next/server";

import { checkRerankerHealth } from "@/server/ai";
import { checkDatabaseConnection } from "@/server/data-access/health";

export type HealthResponse = {
  status: "healthy" | "unhealthy";
  timestamp: string;
  checks: {
    database: {
      status: "up" | "down";
      latencyMs?: number;
      error?: string;
    };
    reranker: {
      status: "up" | "down";
      latencyMs?: number;
      error?: string;
    };
  };
};

export async function GET(): Promise<NextResponse<HealthResponse>> {
  const timestamp = new Date().toISOString();
  const [dbHealth, rerankerHealth] = await Promise.all([
    checkDatabaseConnection(),
    checkRerankerHealth(),
  ]);

  const response: HealthResponse = {
    status: dbHealth.status === "up" ? "healthy" : "unhealthy",
    timestamp,
    checks: {
      database: {
        status: dbHealth.status,
        ...(dbHealth.latencyMs !== undefined && {
          latencyMs: dbHealth.latencyMs,
        }),
        ...(dbHealth.error && { error: dbHealth.error }),
      },
      reranker: {
        status: rerankerHealth.status,
        ...(rerankerHealth.latencyMs !== undefined && {
          latencyMs: rerankerHealth.latencyMs,
        }),
        ...(rerankerHealth.error && { error: rerankerHealth.error }),
      },
    },
  };

  return NextResponse.json(response);
}
