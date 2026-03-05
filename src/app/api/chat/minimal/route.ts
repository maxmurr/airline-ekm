import type { UIMessageChunk } from "ai";
import { createUIMessageStreamResponse, streamText } from "ai";

import { env } from "@/env";
import { AGENT } from "@/lib/constants";
import { getActiveTraceId } from "@/lib/trace";
import {
  getMinimalSystemPrompt,
  retrieveContext,
} from "@/server/ai/agents/airline-minimal";
import { provider } from "@/server/ai/provider";
import {
  createCapturingTransformStreamWithCallback,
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

type ChatMinimalRequestBody = {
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
  const body = (await request.json()) as ChatMinimalRequestBody;
  const requestId = crypto.randomUUID();
  const startTime = Date.now();

  logger.info({
    event: "ai_minimal_request_start",
    requestId,
    sessionId: body.id,
    messageCount: body.messages.length,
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
      const cached = await findCachedResponse(query, body.messages, "minimal");

      if (cached) {
        const duration = Date.now() - startTime;
        logger.info({
          event: "semantic_cache_hit",
          requestId,
          sessionId: body.id,
          endpointType: "minimal",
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
    endpointType: "minimal",
  });

  const context = await retrieveContext(query);

  const prunedMessages = body.messages
    .slice(-AGENT.MAX_HISTORY_MESSAGES)
    .map((msg) => {
      const content =
        msg.content ?? msg.parts?.find((p) => p.type === "text")?.text ?? "";
      return { role: msg.role as "user" | "assistant", content };
    });

  const result = streamText({
    model: provider.languageModel("chat-model"),
    system: getMinimalSystemPrompt(context),
    messages: prunedMessages,
    maxRetries: AGENT.MAX_RETRIES,
    experimental_telemetry: {
      isEnabled: true,
      functionId: "airline-minimal",
      recordInputs: true,
      recordOutputs: true,
      metadata: {
        agentType: "minimal",
        sessionId: body.id,
        model: "qwen/qwen3-vl-30b-a3b-instruct",
      },
    },
    onFinish: ({ usage }) => {
      const duration = Date.now() - startTime;
      const inputTokens = usage.inputTokens ?? 0;
      const outputTokens = usage.outputTokens ?? 0;

      if (outputTokens === 0) {
        logger.warn({
          event: "ai_minimal_request_zero_tokens",
          requestId,
          sessionId: body.id,
          duration,
          inputTokens,
          outputTokens,
        });
      }

      logger.info({
        event: "ai_minimal_request_success",
        requestId,
        sessionId: body.id,
        duration,
        inputTokens,
        outputTokens,
        totalTokens: inputTokens + outputTokens,
      });
    },
  });

  const captureStream =
    createCapturingTransformStreamWithCallback<UIMessageChunk>(
      async (chunks) => {
        try {
          await saveCachedResponse(query, body.messages, "minimal", chunks);
          logger.info({
            event: "semantic_cache_save",
            requestId,
            sessionId: body.id,
            endpointType: "minimal",
            chunksCount: chunks.length,
          });
        } catch (error) {
          logger.warn({
            event: "semantic_cache_save_error",
            requestId,
            sessionId: body.id,
            error: error instanceof Error ? error.message : "Unknown error",
          });
        }
      }
    );

  const uiStream = result.toUIMessageStream();
  const teedStream = uiStream.pipeThrough(captureStream);

  const response = createUIMessageStreamResponse({
    stream: teedStream,
  });

  const traceId = getActiveTraceId();
  const extraHeaders: Record<string, string> = { "X-Cache-Hit": "false" };
  if (traceId) extraHeaders["X-Trace-Id"] = traceId;

  return addHeaders(response, extraHeaders);
}
