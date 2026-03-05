import type { ModelMessage } from "ai";

import { env } from "@/env";
import { AGENT } from "@/lib/constants";
import { createAirlineAgent } from "@/server/ai/agents/airline";
import { logger } from "@/server/logger";

type OpenAIMessage = {
  role: "system" | "user" | "assistant" | "tool";
  content: string | null;
  name?: string;
  tool_calls?: Array<{
    id: string;
    type: "function";
    function: {
      name: string;
      arguments: string;
    };
  }>;
  tool_call_id?: string;
};

type OpenAITool = {
  type: "function";
  function: {
    name: string;
    description?: string;
    parameters?: Record<string, unknown>;
  };
};

type ChatCompletionRequest = {
  model: string;
  messages: OpenAIMessage[];
  temperature?: number;
  max_tokens?: number;
  top_p?: number;
  frequency_penalty?: number;
  presence_penalty?: number;
  stop?: string | string[];
  stream?: boolean;
  tools?: OpenAITool[];
  tool_choice?:
    | "none"
    | "auto"
    | "required"
    | { type: "function"; function: { name: string } };
};

type ChatCompletionChoice = {
  index: number;
  message: {
    role: string;
    content: string;
  };
  finish_reason: string;
};

type ChatCompletionStreamChoice = {
  index: number;
  delta: {
    role?: string;
    content?: string;
  };
  finish_reason: string | null;
};

type ChatCompletionUsage = {
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
};

type ChatCompletionResponse = {
  id: string;
  object: string;
  created: number;
  model: string;
  choices: ChatCompletionChoice[];
  usage: ChatCompletionUsage;
  system_fingerprint?: string;
};

type ChatCompletionStreamResponse = {
  id: string;
  object: string;
  created: number;
  model: string;
  choices: ChatCompletionStreamChoice[];
  system_fingerprint?: string;
};

type ErrorResponse = {
  error: {
    message: string;
    type: string;
    param: string | null;
    code: string | null;
  };
};

function convertToModelMessages(
  openaiMessages: OpenAIMessage[]
): ModelMessage[] {
  return openaiMessages
    .filter((msg) => msg.role !== "tool") // Filter out tool messages as they're handled internally by the agent
    .map((msg) => ({
      role: msg.role as "system" | "user" | "assistant",
      content: msg.content ?? "",
    }));
}

export async function POST(request: Request): Promise<Response> {
  try {
    // Validate Authorization header first
    const authHeader = request.headers.get("Authorization");
    const apiKey = authHeader?.replace("Bearer ", "").trim();

    if (!apiKey) {
      return Response.json(
        {
          error: {
            message: "Authorization header is required",
            type: "invalid_request_error",
            param: null,
            code: "missing_api_key",
          },
        } as ErrorResponse,
        { status: 401 }
      );
    }

    // Validate API key if REVALIDATE_SECRET is configured
    if (env.REVALIDATE_SECRET && apiKey !== env.REVALIDATE_SECRET) {
      return Response.json(
        {
          error: {
            message: "Invalid API key provided",
            type: "invalid_request_error",
            param: null,
            code: "invalid_api_key",
          },
        } as ErrorResponse,
        { status: 401 }
      );
    }

    const body = (await request.json()) as ChatCompletionRequest;

    // Validate required fields
    if (!body.model) {
      return Response.json(
        {
          error: {
            message: "Missing required parameter: 'model'",
            type: "invalid_request_error",
            param: "model",
            code: null,
          },
        } as ErrorResponse,
        { status: 400 }
      );
    }

    if (!body.messages || !Array.isArray(body.messages)) {
      return Response.json(
        {
          error: {
            message: "Missing required parameter: 'messages'",
            type: "invalid_request_error",
            param: "messages",
            code: null,
          },
        } as ErrorResponse,
        { status: 400 }
      );
    }

    if (body.messages.length === 0) {
      return Response.json(
        {
          error: {
            message: "Messages array cannot be empty",
            type: "invalid_request_error",
            param: "messages",
            code: null,
          },
        } as ErrorResponse,
        { status: 400 }
      );
    }

    const requestId = `chatcmpl-${crypto.randomUUID()}`;
    const startTime = Date.now();
    const createdTimestamp = Math.floor(startTime / 1000);

    logger.info({
      event: body.stream ? "ai_stream_request_start" : "ai_sync_request_start",
      requestId,
      model: body.model,
      messageCount: body.messages.length,
      hasTools: !!body.tools,
      toolChoice: body.tool_choice,
      temperature: body.temperature,
      maxTokens: body.max_tokens,
    });

    const modelMessages = convertToModelMessages(body.messages);
    const prunedMessages = modelMessages.slice(-AGENT.MAX_HISTORY_MESSAGES);

    // Handle streaming requests
    if (body.stream === true) {
      const agent = createAirlineAgent({
        metadata: {
          fromApi: true,
          streaming: true,
        },
      });

      const streamResult = await agent.stream({ messages: prunedMessages });

      const encoder = new TextEncoder();
      let totalInputTokens = 0;
      let totalOutputTokens = 0;
      let isFirstChunk = true;

      const readableStream = new ReadableStream({
        async start(controller) {
          try {
            for await (const chunk of streamResult.fullStream) {
              // Track usage
              if (
                chunk.type === "finish" &&
                "usage" in chunk &&
                chunk.usage &&
                typeof chunk.usage === "object"
              ) {
                const usage = chunk.usage as {
                  inputTokens?: number;
                  outputTokens?: number;
                };
                totalInputTokens = usage.inputTokens ?? 0;
                totalOutputTokens = usage.outputTokens ?? 0;
              }

              // Send text deltas
              if (
                chunk.type === "text-delta" &&
                "textDelta" in chunk &&
                typeof chunk.textDelta === "string"
              ) {
                const streamResponse: ChatCompletionStreamResponse = {
                  id: requestId,
                  object: "chat.completion.chunk",
                  created: createdTimestamp,
                  model: body.model,
                  system_fingerprint: "airline-rag-v1",
                  choices: [
                    {
                      index: 0,
                      delta: isFirstChunk
                        ? { role: "assistant", content: chunk.textDelta }
                        : { content: chunk.textDelta },
                      finish_reason: null,
                    },
                  ],
                };

                isFirstChunk = false;
                controller.enqueue(
                  encoder.encode(`data: ${JSON.stringify(streamResponse)}\n\n`)
                );
              }

              // Send final chunk with finish_reason
              if (chunk.type === "finish") {
                const finalChunk: ChatCompletionStreamResponse = {
                  id: requestId,
                  object: "chat.completion.chunk",
                  created: createdTimestamp,
                  model: body.model,
                  system_fingerprint: "airline-rag-v1",
                  choices: [
                    {
                      index: 0,
                      delta: {},
                      finish_reason: "stop",
                    },
                  ],
                };

                controller.enqueue(
                  encoder.encode(`data: ${JSON.stringify(finalChunk)}\n\n`)
                );
                controller.enqueue(encoder.encode("data: [DONE]\n\n"));

                const duration = Date.now() - startTime;
                logger.info({
                  event: "ai_stream_request_success",
                  requestId,
                  duration,
                  inputTokens: totalInputTokens,
                  outputTokens: totalOutputTokens,
                  totalTokens: totalInputTokens + totalOutputTokens,
                });

                controller.close();
              }
            }
          } catch (error) {
            logger.error({
              event: "ai_stream_request_error",
              requestId,
              error: error instanceof Error ? error.message : "Unknown error",
            });
            controller.error(error);
          }
        },
      });

      return new Response(readableStream, {
        headers: {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache",
          Connection: "keep-alive",
        },
      });
    }

    // Handle non-streaming requests
    const agent = createAirlineAgent({
      metadata: {
        fromApi: true,
      },
      onFinish: ({ totalUsage }) => {
        const duration = Date.now() - startTime;
        const inputTokens = totalUsage.inputTokens ?? 0;
        const outputTokens = totalUsage.outputTokens ?? 0;

        if (outputTokens === 0) {
          logger.warn({
            event: "ai_sync_request_zero_tokens",
            requestId,
            duration,
            inputTokens,
            outputTokens,
          });
        }

        logger.info({
          event: "ai_sync_request_success",
          requestId,
          duration,
          inputTokens,
          outputTokens,
          totalTokens: inputTokens + outputTokens,
        });
      },
    });

    const result = await agent.generate({ messages: prunedMessages });

    const inputTokens = result.usage.inputTokens ?? 0;
    const outputTokens = result.usage.outputTokens ?? 0;

    const response: ChatCompletionResponse = {
      id: requestId,
      object: "chat.completion",
      created: createdTimestamp,
      model: body.model,
      system_fingerprint: "airline-rag-v1",
      choices: [
        {
          index: 0,
          message: {
            role: "assistant",
            content: result.text,
          },
          finish_reason: "stop",
        },
      ],
      usage: {
        prompt_tokens: inputTokens,
        completion_tokens: outputTokens,
        total_tokens: inputTokens + outputTokens,
      },
    };

    return Response.json(response, {
      headers: {
        "Content-Type": "application/json",
      },
    });
  } catch (error) {
    logger.error({
      event: "ai_sync_request_error",
      error: error instanceof Error ? error.message : "Unknown error",
    });

    return Response.json(
      {
        error: {
          message: error instanceof Error ? error.message : "Unknown error",
          type: "server_error",
          param: null,
          code: null,
        },
      } as ErrorResponse,
      { status: 500 }
    );
  }
}
