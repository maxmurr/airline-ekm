import type { InferUITools, LanguageModelUsage, UIMessage } from "ai";
import { pruneMessages, stepCountIs, ToolLoopAgent } from "ai";

import { AGENT } from "@/lib/constants";
import { type DomainId, getDomainConfig } from "../domains";
import { provider } from "../provider";
import { createSearchTool } from "../tools/search";

type CreateDomainAgentOptions = {
  onFinish?: (event: { totalUsage: LanguageModelUsage }) => void;
  onStepFinish?: (event: { usage: LanguageModelUsage }) => void;
  metadata?: Record<string, string | number | boolean>;
};

const getTools = (domainId: DomainId) => {
  const domainConfig = getDomainConfig(domainId);
  return {
    search: createSearchTool(domainConfig.searchToolDescription),
  };
};

export type DomainTools = ReturnType<typeof getTools>;

export type MessageMetadata = {
  createdAt?: string;
};

export type DomainMessage = UIMessage<
  MessageMetadata,
  never,
  InferUITools<DomainTools>
>;

export const createDomainAgent = (
  domainId: DomainId,
  options?: CreateDomainAgentOptions
) => {
  const domainConfig = getDomainConfig(domainId);

  return new ToolLoopAgent({
    model: provider.languageModel("chat-model"),
    instructions: domainConfig.systemPrompt,
    tools: getTools(domainId),
    stopWhen: [stepCountIs(AGENT.MAX_STEPS)],
    maxRetries: AGENT.MAX_RETRIES,
    experimental_telemetry: {
      isEnabled: true,
      functionId: `${domainId}-agent`,
      recordInputs: true,
      recordOutputs: true,
      metadata: {
        agentType: "full",
        domain: domainId,
        model: "qwen/qwen3-vl-30b-a3b-instruct",
        ...options?.metadata,
      },
    },
    onFinish: options?.onFinish,
    onStepFinish: options?.onStepFinish,
    prepareStep: async ({ messages, stepNumber }) => {
      const prunedMessages = pruneMessages({
        messages,
        toolCalls: "before-last-message",
        reasoning: "before-last-message",
        emptyMessages: "remove",
      });

      if (process.env.NODE_ENV === "development") {
        console.log(
          `[${domainId}-agent] step:`,
          stepNumber,
          "messages:",
          JSON.stringify(prunedMessages, null, 2)
        );
      }

      return {
        messages: prunedMessages,
        toolChoice: stepNumber === 0 ? "required" : "auto",
      };
    },
  });
};
