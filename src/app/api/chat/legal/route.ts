import type { UIMessageChunk } from "ai";
import { createAgentUIStreamResponse, createUIMessageStreamResponse } from "ai";

import { env } from "@/env";
import { AGENT } from "@/lib/constants";
import { getActiveTraceId } from "@/lib/trace";
import { createDomainAgent } from "@/server/ai/agents/domain-agent";
import {
  createCapturingTransformStream,
  findCachedResponse,
  replayCachedResponse,
  saveCachedResponse,
} from "@/server/cache";
import { logger } from "@/server/logger";

type MessagePart = {
  type: string;
  text?: string;
};

type Message = {
  role: string;
  content?: string;
  parts?: MessagePart[];
};

type ChatRequestBody = {
  id: string;
  messages: Message[];
};

function addHeaders(response: Response, headers: Record<string, string>) {
  const newHeaders = new Headers(response.headers);
  for (const [key, value] of Object.entries(headers)) {
    newHeaders.set(key, value);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: newHeaders,
  });
}

export async function POST(request: Request): Promise<Response> {
  const body = (await request.json()) as ChatRequestBody;
  const requestId = crypto.randomUUID();
  const startTime = Date.now();

  logger.info({
    event: "ai_request_start",
    requestId,
    sessionId: body.id,
    messageCount: body.messages.length,
    domain: "legal",
  });

  const lastUserMessage = [...body.messages]
    .reverse()
    .find((m) => m.role === "user");

  const query =
    lastUserMessage?.content ??
    lastUserMessage?.parts?.find((p) => p.type === "text")?.text ??
    "";

  if (env.ENABLE_CACHE) {
    try {
      const cached = await findCachedResponse(query, body.messages, "legal");

      if (cached) {
        const duration = Date.now() - startTime;
        logger.info({
          event: "semantic_cache_hit",
          requestId,
          sessionId: body.id,
          endpointType: "legal",
          duration,
          similarity: cached.similarity,
          originalQuery: cached.originalQuery,
        });

        const replayStream = replayCachedResponse<UIMessageChunk>(
          cached.responseChunks as UIMessageChunk[]
        );

        const response = createUIMessageStreamResponse({
          stream: replayStream,
        });

        const traceId = getActiveTraceId();
        const extraHeaders: Record<string, string> = { "X-Cache-Hit": "true" };
        if (traceId) extraHeaders["X-Trace-Id"] = traceId;

        return addHeaders(response, extraHeaders);
      }
    } catch (error) {
      logger.warn({
        event: "semantic_cache_lookup_error",
        requestId,
        sessionId: body.id,
        error: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }

  logger.info({
    event: "semantic_cache_miss",
    requestId,
    sessionId: body.id,
    endpointType: "legal",
  });

  const agent = createDomainAgent("legal", {
    onFinish: ({ totalUsage }) => {
      const duration = Date.now() - startTime;
      const inputTokens = totalUsage.inputTokens ?? 0;
      const outputTokens = totalUsage.outputTokens ?? 0;

      if (outputTokens === 0) {
        logger.warn({
          event: "ai_request_zero_tokens",
          requestId,
          sessionId: body.id,
          duration,
          inputTokens,
          outputTokens,
          domain: "legal",
        });
      }

      logger.info({
        event: "ai_request_success",
        requestId,
        sessionId: body.id,
        duration,
        inputTokens,
        outputTokens,
        totalTokens: inputTokens + outputTokens,
        domain: "legal",
      });
    },
  });

  const prunedMessage = body.messages.slice(-AGENT.MAX_HISTORY_MESSAGES);

  try {
    const response = await createAgentUIStreamResponse({
      agent,
      messages: prunedMessage,
    });

    const { stream: captureStream, getChunks } =
      createCapturingTransformStream<Uint8Array>();

    const originalBody = response.body;
    if (originalBody) {
      const teedStream = originalBody.pipeThrough(captureStream);

      const newResponse = new Response(teedStream, {
        status: response.status,
        statusText: response.statusText,
        headers: response.headers,
      });

      const saveToCache = async () => {
        await new Promise((resolve) => setTimeout(resolve, 100));

        const rawChunks = getChunks();
        if (rawChunks.length === 0) return;

        try {
          const decoder = new TextDecoder();
          const chunks: UIMessageChunk[] = [];

          for (const chunk of rawChunks) {
            const text = decoder.decode(chunk, { stream: true });
            const lines = text.split("\n").filter((line) => line.trim());
            for (const line of lines) {
              if (line.startsWith("data: ")) {
                try {
                  const data = JSON.parse(line.slice(6));
                  chunks.push(data as UIMessageChunk);
                } catch {
                  // non-JSON line
                }
              }
            }
          }

          if (chunks.length > 0) {
            await saveCachedResponse(query, body.messages, "legal", chunks);
            logger.info({
              event: "semantic_cache_save",
              requestId,
              sessionId: body.id,
              endpointType: "legal",
              chunksCount: chunks.length,
            });
          }
        } catch (error) {
          logger.warn({
            event: "semantic_cache_save_error",
            requestId,
            sessionId: body.id,
            error: error instanceof Error ? error.message : "Unknown error",
          });
        }
      };

      void saveToCache();

      const traceId = getActiveTraceId();
      const extraHeaders: Record<string, string> = { "X-Cache-Hit": "false" };
      if (traceId) extraHeaders["X-Trace-Id"] = traceId;

      return addHeaders(newResponse, extraHeaders);
    }

    const traceId = getActiveTraceId();
    if (traceId) {
      return addHeaders(response, {
        "X-Trace-Id": traceId,
        "X-Cache-Hit": "false",
      });
    }

    return addHeaders(response, { "X-Cache-Hit": "false" });
  } catch (error) {
    const duration = Date.now() - startTime;
    logger.error({
      event: "ai_request_error",
      requestId,
      sessionId: body.id,
      duration,
      error: error instanceof Error ? error.message : "Unknown error",
      domain: "legal",
    });
    throw error;
  }
}
