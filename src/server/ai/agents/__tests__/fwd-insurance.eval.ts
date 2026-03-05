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
The response doesn't need to be word-for-word identical, but should convey the same core concepts and be factually consistent.
For Thai language responses, evaluate the meaning and concepts, not the exact wording.`,
  choice_scores: { A: 1, B: 0.7, C: 0.4, D: 0 },
  use_cot: true,
});

const createMessages = (question: string): ModelMessage[] => [
  { role: "user", content: question },
];

evalite<string, string, string>("FWD Insurance RAG Agent", {
  data: async () => [
    {
      input: "ใครคือผู้ทำการชักชวนในธุรกิจประกันชีวิต?",
      expected: "ตัวแทน",
    },
    {
      input:
        "อธิบายความสัมพันธ์ระหว่าง 'ตัวแทน' และ 'บริษัท' ในธุรกิจประกันชีวิต?",
      expected:
        "'ตัวแทน' คือผู้ทำการชักชวนลูกค้า ส่วน 'บริษัท' คือผู้รับประกันที่ทำสัญญากับลูกค้า",
    },
    {
      input:
        "จรรยาบรรณตัวแทนประกันชีวิตข้อใดระบุถึงการมีความซื่อสัตย์ต่อผู้เอาประกันภัย บริษัท และเพื่อนร่วมอาชีพ?",
      expected: "ข้อ 1",
    },
    {
      input:
        "อธิบายว่าจรรยาบรรณข้อ 7 ของตัวแทนประกันชีวิต FWD insurance มีเนื้อหาเกี่ยวกับอะไร?",
      expected:
        "จรรยาบรรณข้อ 7 ระบุว่าตัวแทนประกันชีวิตไม่ควรแนะนำให้ผู้เอาประกันภัยสละกรมธรรม์เดิมเพื่อทำสัญญาใหม่ หากทำให้ผู้เอาประกันภัยเสียประโยชน์",
    },
    {
      input:
        "จรรยาบรรณข้อที่ 1 ของตัวแทนประกันชีวิต FWD insurance กล่าวถึงสิ่งใดเป็นหลัก?",
      expected: "ความซื่อสัตย์",
    },
    {
      input:
        "การกระทำของนาง ก. ในการชักชวนน้องสาวให้สมัครเป็นตัวแทนประกันชีวิตของบริษัท สอง จำกัด และขายประกันแทนน้องสาวถือว่าผิดจรรยาบรรณหรือไม่? เพราะเหตุใด?",
      expected: "ผิด เพราะขาดความซื่อสัตย์ต่อบริษัทและผู้เอาประกันภัย",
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
