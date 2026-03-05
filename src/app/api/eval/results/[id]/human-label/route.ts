import type { NextRequest } from "next/server";
import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";

import { CACHE_TAGS } from "@/lib/constants";
import { db } from "@/server/db";
import { evalResults } from "@/server/db/schema";

const updateHumanLabelSchema = z.object({
  humanLabel: z.string().min(1),
  humanLabelType: z.enum(["score", "enum", "pass_fail"]),
});

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: NextRequest, { params }: RouteParams) {
  const { id } = await params;

  try {
    // Check if result exists
    const result = await db.query.evalResults.findFirst({
      where: eq(evalResults.id, id),
    });

    if (!result) {
      return NextResponse.json({ error: "Result not found" }, { status: 404 });
    }

    const body = await request.json();
    const validatedData = updateHumanLabelSchema.parse(body);

    // Update the result with human label
    const [updatedResult] = await db
      .update(evalResults)
      .set({
        humanLabel: validatedData.humanLabel,
        humanLabelType: validatedData.humanLabelType,
        humanLabeledAt: new Date(),
      })
      .where(eq(evalResults.id, id))
      .returning();

    if (!updatedResult) {
      return NextResponse.json(
        { error: "Failed to update human label" },
        { status: 500 }
      );
    }

    revalidateTag(CACHE_TAGS.EVAL_RESULTS as string, { expire: 0 });

    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Invalid request data", details: error.format() },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { error: "Failed to update human label" },
      { status: 500 }
    );
  }
}
