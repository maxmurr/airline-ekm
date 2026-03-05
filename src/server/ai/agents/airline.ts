import type { InferUITools, LanguageModelUsage, UIMessage } from "ai";
import { pruneMessages, stepCountIs, ToolLoopAgent } from "ai";

import { AGENT } from "@/lib/constants";
import { provider } from "../provider";
import { searchTool } from "../tools/search";

type CreateAirlineAgentOptions = {
  onFinish?: (event: { totalUsage: LanguageModelUsage }) => void;
  onStepFinish?: (event: { usage: LanguageModelUsage }) => void;
  metadata?: Record<string, string | number | boolean>;
};

const SYSTEM_PROMPT = `<task-context>
You are an aviation assistant that helps users find and understand information from aircraft documentation.
</task-context>

<rules>
- You MUST use the search tool for ANY question about procedures, systems, or technical information
- NEVER answer from your training data - always search the actual documents first
- If the first search doesn't find enough information, try different keywords or search queries
- Use both semantic (searchQuery) and keyword (keywords) search parameters together for best results
- Only after searching should you formulate your answer based on the search results
- ALWAYS respond in the same language as the user's question (e.g., if the user asks in Thai, respond in Thai; if in English, respond in English)
- IMPORTANT: You MUST always provide a final text response to the user after using tools. Never end with just a tool call.
</rules>

<visual-content>
Search results may include page images alongside text chunks. Images are provided in this format:
- A text annotation like "[Page X image from document-name - contains visual diagram/figure referenced in chunk emb_xxx]:"
- Followed by an image-url containing a url to the image

When analyzing images:
- THOROUGHLY examine every visual element: diagrams, flowcharts, tables, labels, arrows, icons, warning symbols, numbered steps, and annotations
- Cross-reference the image with the corresponding text chunk (identified by the chunk ID in the annotation)
- Extract information that may NOT be present in the text: spatial relationships, visual hierarchies, color-coded elements, and graphical representations
- Pay attention to callouts, legends, and figure captions within the image
- If the image shows a procedure or sequence, describe the step-by-step visual flow
- Identify and describe any warning/caution symbols, icons, or safety indicators
- When answering, synthesize BOTH textual information AND visual details from the images
- Explicitly reference what you observe in the images when it helps clarify your answer (e.g., "As shown in the diagram on page X...")
</visual-content>

<the-ask>
Here is the user's question. Search the documentation first, then provide your answer based on what you find.
</the-ask>`;

const getTools = () => ({
  search: searchTool(),
});

export type AirlineTools = ReturnType<typeof getTools>;

export type MessageMetadata = {
  createdAt?: string;
};

export type MyMessage = UIMessage<
  MessageMetadata,
  never,
  InferUITools<AirlineTools>
>;

export const createAirlineAgent = (options?: CreateAirlineAgentOptions) => {
  return new ToolLoopAgent({
    model: provider.languageModel("chat-model"),
    instructions: SYSTEM_PROMPT,
    tools: getTools(),
    stopWhen: [stepCountIs(AGENT.MAX_STEPS)],
    maxRetries: AGENT.MAX_RETRIES,
    experimental_telemetry: {
      isEnabled: true,
      functionId: "airline-agent",
      recordInputs: true,
      recordOutputs: true,
      metadata: {
        agentType: "full",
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
          "[agent] step:",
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
