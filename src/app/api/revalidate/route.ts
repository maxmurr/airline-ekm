import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";

import { env } from "@/env";
import { ALL_CACHE_TAGS, CACHE_TAGS } from "@/lib/constants";
import { clearSemanticCache } from "@/server/cache";

type RevalidateRequestBody = {
  secret: string;
  tags?: string[];
};

type RevalidateSuccessResponse = {
  revalidated: true;
  tags: string[];
  semanticCacheCleared: boolean;
  timestamp: string;
};

type RevalidateErrorResponse = {
  error: string;
};

export async function POST(
  request: Request
): Promise<NextResponse<RevalidateSuccessResponse | RevalidateErrorResponse>> {
  const body = (await request.json()) as RevalidateRequestBody;

  if (body.secret !== env.REVALIDATE_SECRET) {
    return NextResponse.json({ error: "Invalid secret" }, { status: 401 });
  }

  const tags = body.tags ?? ALL_CACHE_TAGS;
  let semanticCacheCleared = false;

  if (tags.includes(CACHE_TAGS.SEMANTIC_CACHE)) {
    try {
      await clearSemanticCache();
      semanticCacheCleared = true;
    } catch {
      // continue without failing
    }
  }

  for (const tag of tags) {
    revalidateTag(tag, { expire: 0 });
  }

  return NextResponse.json({
    revalidated: true,
    tags,
    semanticCacheCleared,
    timestamp: new Date().toISOString(),
  });
}
