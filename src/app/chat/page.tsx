import type { Metadata } from "next";

import { Chat } from "./_components/Chat";

export const metadata: Metadata = {
  title: "Chat",
  description:
    "AI-powered chat interface for querying A350 aircraft documentation",
};

export default async function ChatPage() {
  return <Chat />;
}
