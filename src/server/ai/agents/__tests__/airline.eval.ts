import type { ModelMessage } from "ai";
import { LLMClassifierFromSpec } from "autoevals";
import { evalite } from "evalite";
import OpenAI from "openai";

import { createAirlineAgent } from "../airline";

const openRouterClient = new OpenAI({
  baseURL: "https://openrouter.ai/api/v1",
  apiKey: process.env.OPENROUTER_API_KEY,
});

const Relevance = LLMClassifierFromSpec("Relevance", {
  prompt: `You are evaluating whether an AI assistant's response is relevant to the expected answer.

Question: {{input}}
Expected Answer: {{expected}}
AI Response: {{output}}

Evaluate if the AI response covers the same key information and meaning as the expected answer.
The response doesn't need to be word-for-word identical, but should convey the same core concepts and be factually consistent.`,
  choice_scores: { A: 1, B: 0.7, C: 0.4, D: 0 },
  use_cot: true,
});

const createMessages = (question: string): ModelMessage[] => [
  { role: "user", content: question },
];

evalite<string, string, string>("Airline RAG Agent", {
  data: async () => [
    {
      input: "What is maximum Tiller (nose wheel steering) degree we can move",
      expected:
        "The maximum tiller (nose wheel steering) angle is 72° for the A350-900 and 75° for the A350-1000, as indicated in the taxiing section of the Flight Crew Operating Manual.",
    },
  ],
  task: async (input) => {
    const messages = createMessages(input);
    const result = await createAirlineAgent().generate({ messages });
    return result.text;
  },
  columns: ({ input, output, expected }) => [
    {
      label: "Input",
      value: input,
    },
    {
      label: "Output",
      value: output,
    },
    {
      label: "Expected",
      value: expected,
    },
  ],
  scorers: [
    (args) =>
      Relevance({
        ...args,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- autoevals expects OpenAI v4, we have v6
        client: openRouterClient as any,
        model: "google/gemini-2.5-flash",
      }),
  ],
});
