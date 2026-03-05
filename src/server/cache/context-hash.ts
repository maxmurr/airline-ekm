import { AGENT } from "@/lib/constants";

type MessageLike = {
  role: string;
  content?: string;
  parts?: Array<{ type: string; text?: string }>;
};

function normalizeContent(content: string | undefined): string {
  return (content ?? "").toLowerCase().replace(/\s+/g, " ").trim();
}

function extractContent(message: MessageLike): string {
  if (message.content) {
    return message.content;
  }
  if (message.parts) {
    const textPart = message.parts.find((p) => p.type === "text");
    return textPart?.text ?? "";
  }
  return "";
}

export async function generateContextHash(
  messages: MessageLike[]
): Promise<string> {
  const recentMessages = messages.slice(-AGENT.MAX_HISTORY_MESSAGES);

  const contextString = recentMessages
    .map((m) => `${m.role}:${normalizeContent(extractContent(m))}`)
    .join("|");

  const hashBuffer = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(contextString)
  );

  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
