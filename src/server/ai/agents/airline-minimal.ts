import type { UIMessage } from "ai";

import { SEARCH } from "@/lib/constants";
import { searchViaEmbeddings } from "@/server/search/embeddings";

const MINIMAL_SYSTEM_PROMPT = `You are an aviation assistant that helps users find and understand information from aircraft documentation.

Rules:
- Answer ONLY based on the provided context below. Do NOT use your training knowledge.
- If the context does not contain sufficient information to answer the question, say so clearly.
- ALWAYS respond in the same language as the user's question.
- Be concise but comprehensive in your answers.

<context>
{CONTEXT}
</context>`;

export type MinimalMessage = UIMessage;

export function getMinimalSystemPrompt(context: string) {
  return MINIMAL_SYSTEM_PROMPT.replace("{CONTEXT}", context);
}

export async function retrieveContext(query: string): Promise<string> {
  const chunks = await searchViaEmbeddings(
    query,
    SEARCH.RESULT_LIMIT,
    SEARCH.MIN_SIMILARITY_EMBEDDING
  );

  if (chunks.length === 0) {
    return "No relevant documents found.";
  }

  return chunks
    .map(
      (chunk, index) =>
        `[Document ${index + 1}] (similarity: ${chunk.similarity.toFixed(3)})\n${chunk.content}`
    )
    .join("\n\n---\n\n");
}
