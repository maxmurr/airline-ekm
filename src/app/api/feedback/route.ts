import { z } from "zod";

import { getLangfuse } from "@/lib/langfuse.server";
import { logger } from "@/server/logger";

const feedbackSchema = z.object({
  traceId: z.string().min(1),
  value: z.union([z.literal(0), z.literal(1)]),
  comment: z.string().optional(),
});

export async function POST(request: Request): Promise<Response> {
  const body = await request.json();
  const result = feedbackSchema.safeParse(body);

  if (!result.success) {
    return Response.json(
      { error: "Invalid request body", details: result.error.issues },
      { status: 400 }
    );
  }

  const { traceId, value, comment } = result.data;

  const langfuse = getLangfuse();
  if (!langfuse) {
    logger.warn({ event: "feedback_langfuse_not_configured" });
    return Response.json(
      { error: "Langfuse is not configured" },
      { status: 503 }
    );
  }

  langfuse.score({
    traceId,
    name: "user-feedback",
    value,
    comment: comment ?? undefined,
  });

  await langfuse.flushAsync();

  logger.info({ event: "feedback_success", traceId, value });
  return Response.json({ success: true });
}
