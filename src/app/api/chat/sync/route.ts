import type { ModelMessage } from "ai";

import { env } from "@/env";
import { AGENT } from "@/lib/constants";
import { createAirlineAgent } from "@/server/ai/agents/airline";
import { logger } from "@/server/logger";

type OpenAIMessage = {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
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
};

type ChatCompletionChoice = {
  index: number;
  message: {
    role: string;
    content: string;
  };
  finish_reason: string;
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
  return openaiMessages.map((msg) => ({
    role: msg.role,
    content: msg.content,
  })) as ModelMessage[];
}

export async function POST(request: Request): Promise<Response> {
  try {
    const body = (await request.json()) as ChatCompletionRequest;

    // Check if streaming is requested (not supported in this sync endpoint)
    if (body.stream === true) {
      return Response.json(
        {
          error: {
            message:
              "Streaming is not supported. Use the streaming endpoint instead.",
            type: "invalid_request_error",
            param: "stream",
            code: null,
          },
        } as ErrorResponse,
        { status: 400 }
      );
    }

    // Validate required fields
    if (!body.model) {
      return Response.json(
        {
          error: {
            message: "Model is required",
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
            message: "Messages array is required",
            type: "invalid_request_error",
            param: "messages",
            code: null,
          },
        } as ErrorResponse,
        { status: 400 }
      );
    }

    // Validate secret from Authorization header if REVALIDATE_SECRET is configured
    const authHeader = request.headers.get("Authorization");
    const secret = authHeader?.replace("Bearer ", "").trim();

    if (env.REVALIDATE_SECRET) {
      if (secret !== env.REVALIDATE_SECRET) {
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
    }

    const requestId = crypto.randomUUID();
    const startTime = Date.now();

    logger.info({
      event: "ai_sync_request_start",
      requestId,
      model: body.model,
      messageCount: body.messages.length,
    });

    const agent = createAirlineAgent({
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

    const modelMessages = convertToModelMessages(body.messages);
    const prunedMessages = modelMessages.slice(-AGENT.MAX_HISTORY_MESSAGES);

    const result = await agent.generate({ messages: prunedMessages });

    const inputTokens = result.usage.inputTokens ?? 0;
    const outputTokens = result.usage.outputTokens ?? 0;

    const response: ChatCompletionResponse = {
      id: requestId,
      object: "chat.completion",
      created: startTime,
      model: body.model,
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

    return Response.json(response);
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
