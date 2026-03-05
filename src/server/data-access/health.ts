import { sql } from "drizzle-orm";

import { db } from "@/server/db";

export type DatabaseHealthResult = {
  status: "up" | "down";
  latencyMs?: number;
  error?: string;
};

export async function checkDatabaseConnection(): Promise<DatabaseHealthResult> {
  const start = performance.now();

  try {
    await db.execute(sql`SELECT 1`);
    return {
      status: "up",
      latencyMs: Math.round(performance.now() - start),
    };
  } catch (e) {
    return {
      status: "down",
      error: e instanceof Error ? e.message : "Unknown database error",
    };
  }
}
