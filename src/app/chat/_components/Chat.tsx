"use client";

import type { PromptInputMessage } from "@/components/ai/PromptInput";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useChat } from "@ai-sdk/react";
import { ExpandIcon, RefreshCcwIcon } from "lucide-react";
import { parseAsStringLiteral, useQueryState } from "nuqs";
import posthog from "posthog-js";

import { AgentModeToggle } from "@/app/chat/_components/AgentModeToggle";
import { CopyButton } from "@/app/chat/_components/CopyButton";
import { BouncingDots } from "@/components/ai/BouncingDots";
import {
  Conversation,
  ConversationContent,
  ConversationScrollButton,
} from "@/components/ai/Conversation";
import { DocumentDownloadLink } from "@/components/ai/DocumentDownloadLink";
import { Loader } from "@/components/ai/Loader";
import {
  Message,
  MessageAction,
  MessageActions,
  MessageContent,
  MessageResponse,
} from "@/components/ai/Message";
import {
  PromptInput,
  PromptInputAttachment,
  PromptInputAttachments,
  PromptInputBody,
  PromptInputFooter,
  PromptInputHeader,
  PromptInputSubmit,
  PromptInputTextarea,
  PromptInputTools,
} from "@/components/ai/PromptInput";
import {
  Reasoning,
  ReasoningContent,
  ReasoningTrigger,
} from "@/components/ai/Reasoning";
import {
  Source,
  Sources,
  SourcesContent,
  SourcesTrigger,
} from "@/components/ai/Sources";
import { Tool, ToolContent, ToolHeader } from "@/components/ai/Tool";
import { TopBar } from "@/components/layouts/TopBar";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/Tooltip";
import { TracingChatTransport } from "@/lib/chat-transport";
import { type MyMessage } from "@/server/ai";

const FeedbackDialog = dynamic(
  () => import("./FeedbackDialog").then((mod) => mod.FeedbackDialog),
  { ssr: false }
);

const Sheet = dynamic(
  () => import("@/components/ui/Sheet").then((mod) => mod.Sheet),
  { ssr: false }
);

const SheetContent = dynamic(
  () => import("@/components/ui/Sheet").then((mod) => mod.SheetContent),
  { ssr: false }
);

const SheetHeader = dynamic(
  () => import("@/components/ui/Sheet").then((mod) => mod.SheetHeader),
  { ssr: false }
);

const SheetTitle = dynamic(
  () => import("@/components/ui/Sheet").then((mod) => mod.SheetTitle),
  { ssr: false }
);

const SheetDescription = dynamic(
  () => import("@/components/ui/Sheet").then((mod) => mod.SheetDescription),
  { ssr: false }
);

type SelectedChunk = {
  index: number;
  content: string;
  score?: number;
} | null;

const agentModes = ["full", "minimal"] as const;

export function Chat() {
  const [input, setInput] = useState("");
  const [selectedChunk, setSelectedChunk] = useState<SelectedChunk>(null);
  const [agentMode, setAgentMode] = useQueryState(
    "mode",
    parseAsStringLiteral(agentModes).withDefault("full")
  );

  const [traceIds, setTraceIds] = useState<Map<string, string>>(new Map());
  const pendingTraceIdRef = useRef<string | null>(null);

  const handleTraceId = useCallback((traceId: string | null) => {
    pendingTraceIdRef.current = traceId;
  }, []);

  /* eslint-disable react-hooks/refs -- handleTraceId only accesses ref when called by transport, not during render */
  const transport = useMemo(
    () =>
      new TracingChatTransport({
        api: agentMode === "full" ? "/api/chat/legal" : "/api/chat/minimal",
        onTraceId: handleTraceId,
      }),
    [agentMode, handleTraceId]
  );
  /* eslint-enable react-hooks/refs */

  const { messages, sendMessage, status, regenerate } = useChat<MyMessage>({
    id: `chat-${agentMode}`,
    transport,
  });

  useEffect(() => {
    const lastMessage = messages.at(-1);
    if (
      lastMessage?.id &&
      lastMessage?.role === "assistant" &&
      pendingTraceIdRef.current &&
      !traceIds.has(lastMessage.id)
    ) {
      const traceId = pendingTraceIdRef.current;
      setTraceIds((prev) => new Map(prev).set(lastMessage.id, traceId));
    }
  }, [messages, traceIds]);

  const getTraceIdForMessage = useCallback(
    (messageId: string): string | undefined => traceIds.get(messageId),
    [traceIds]
  );

  const handleSubmit = (message: PromptInputMessage) => {
    const hasText = Boolean(message.text);
    const hasAttachments = Boolean(message.files?.length);
    if (!(hasText || hasAttachments)) {
      return;
    }
    void sendMessage({
      text: message.text || "Sent with attachments",
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      files: message.files as any,
      metadata: {
        createdAt: new Date().toISOString(),
      },
    });
    setInput("");

    posthog.capture("chat_message_sent", {
      has_text: hasText,
      has_attachments: hasAttachments,
      attachment_count: message.files?.length ?? 0,
      agent_mode: agentMode,
    });
  };

  return (
    <>
      <TopBar showSidebar={true} title="Chat" />
      <div className="relative mx-auto flex min-h-0 w-full max-w-4xl flex-1 flex-col p-6">
        <div className="flex min-h-0 flex-1 flex-col">
          <Conversation className="min-h-0 flex-1">
            <ConversationContent className="gap-0 pb-16">
              {messages.map((message) => (
                <div key={message.id}>
                  {message.role === "assistant" &&
                    message.parts.filter((part) => part.type === "source-url")
                      .length > 0 && (
                      <Sources>
                        <SourcesTrigger
                          count={
                            message.parts.filter(
                              (part) => part.type === "source-url"
                            ).length
                          }
                        />
                        {message.parts
                          .filter((part) => part.type === "source-url")
                          .map((part, i) => (
                            <SourcesContent key={`${message.id}-${i}`}>
                              <Source
                                key={`${message.id}-${i}`}
                                href={part.url}
                                title={part.url}
                              />
                            </SourcesContent>
                          ))}
                      </Sources>
                    )}
                  {message.parts.map((part, i) => {
                    switch (part.type) {
                      case "text":
                        return (
                          <Message
                            key={`${message.id}-${i}`}
                            from={message.role}
                          >
                            <MessageContent>
                              <MessageResponse>{part.text}</MessageResponse>
                            </MessageContent>
                            {!(
                              message.id === messages.at(-1)?.id &&
                              status === "streaming"
                            ) && (
                              <MessageActions
                                className={
                                  message.role === "user"
                                    ? "justify-end"
                                    : undefined
                                }
                              >
                                {message.role === "user" &&
                                  message.metadata?.createdAt && (
                                    <span className="text-muted-foreground text-xs">
                                      {new Date(
                                        message.metadata.createdAt
                                      ).toLocaleTimeString([], {
                                        hour: "2-digit",
                                        minute: "2-digit",
                                      })}
                                    </span>
                                  )}
                                <CopyButton text={part.text} />
                                {message.role === "assistant" && (
                                  <>
                                    <FeedbackDialog
                                      type="positive"
                                      traceId={getTraceIdForMessage(message.id)}
                                    />
                                    <FeedbackDialog
                                      type="negative"
                                      traceId={getTraceIdForMessage(message.id)}
                                    />
                                    {message.id === messages.at(-1)?.id && (
                                      <MessageAction
                                        onClick={() => {
                                          void regenerate();
                                          posthog.capture(
                                            "chat_response_regenerated",
                                            {
                                              agent_mode: agentMode,
                                            }
                                          );
                                        }}
                                        label="Retry"
                                        tooltip="Retry"
                                        className="group/action cursor-pointer"
                                      >
                                        <RefreshCcwIcon className="text-muted-foreground group-hover/action:text-foreground size-3 transition-colors" />
                                      </MessageAction>
                                    )}
                                  </>
                                )}
                              </MessageActions>
                            )}
                          </Message>
                        );
                      case "reasoning":
                        return (
                          <Reasoning
                            key={`${message.id}-${i}`}
                            className="w-full"
                            isStreaming={
                              status === "streaming" &&
                              i === message.parts.length - 1 &&
                              message.id === messages.at(-1)?.id
                            }
                          >
                            <ReasoningTrigger />
                            <ReasoningContent>{part.text}</ReasoningContent>
                          </Reasoning>
                        );
                      case "tool-search": {
                        const searchPart = part;
                        const toolInput = searchPart.input;
                        const output = searchPart.output;
                        return (
                          <Tool
                            key={`${message.id}-${i}`}
                            className="w-full"
                            defaultOpen={false}
                          >
                            <ToolHeader
                              title="Search Documentation"
                              type={searchPart.type}
                              state={searchPart.state}
                            />
                            <ToolContent>
                              <div className="space-y-4 p-4">
                                {toolInput && (
                                  <div className="space-y-2">
                                    <h4 className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
                                      Search Parameters
                                    </h4>
                                    <div className="bg-muted/50 space-y-1 rounded-md p-3 text-sm">
                                      {toolInput.keywords && (
                                        <div>
                                          <span className="text-muted-foreground">
                                            Keywords:
                                          </span>{" "}
                                          <span className="font-medium">
                                            {toolInput.keywords}
                                          </span>
                                        </div>
                                      )}
                                      {toolInput.searchQuery && (
                                        <div>
                                          <span className="text-muted-foreground">
                                            Query:
                                          </span>{" "}
                                          <span className="font-medium">
                                            {toolInput.searchQuery}
                                          </span>
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                )}

                                {searchPart.state === "output-available" &&
                                  output?.chunks && (
                                    <div className="space-y-2">
                                      <h4 className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
                                        Results ({output.chunks.length} found)
                                      </h4>
                                      <div className="max-h-64 space-y-2 overflow-y-auto">
                                        {output.chunks.map((chunk, idx) => (
                                          <div
                                            key={chunk.id || idx}
                                            onClick={() => {
                                              setSelectedChunk({
                                                index: idx,
                                                content: chunk.content,
                                                score: chunk.score,
                                              });
                                              posthog.capture("chunk_viewed", {
                                                chunk_index: idx,
                                                chunk_score: chunk.score,
                                                total_chunks:
                                                  output.chunks.length,
                                              });
                                            }}
                                            className="group/chunk bg-muted/30 hover:bg-muted/50 hover:border-foreground/20 cursor-pointer rounded-md border p-3 transition-colors duration-150"
                                          >
                                            <div className="text-muted-foreground mb-1 flex items-center justify-between text-xs">
                                              <span>#{idx + 1}</span>
                                              <div className="flex items-center gap-2">
                                                <span>
                                                  Score:{" "}
                                                  {chunk.score?.toFixed(4)}
                                                </span>
                                                <ExpandIcon className="size-3 opacity-0 transition-opacity group-hover/chunk:opacity-100" />
                                              </div>
                                            </div>
                                            <p className="line-clamp-3 text-sm">
                                              {chunk.content}
                                            </p>
                                          </div>
                                        ))}
                                      </div>
                                    </div>
                                  )}

                                {searchPart.state === "output-available" &&
                                  output?.documentGroups &&
                                  output.documentGroups.length > 0 && (
                                    <div className="space-y-2">
                                      <h4 className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
                                        Source Documents (
                                        {output.documentGroups.length})
                                      </h4>
                                      <div className="space-y-2">
                                        {output.documentGroups.map((group) => (
                                          <DocumentDownloadLink
                                            key={group.documentId}
                                            documentId={group.documentId}
                                            downloadUrl={
                                              group.documentDownloadUrl
                                            }
                                            chunkCount={group.totalChunks}
                                            avgScore={group.avgScore}
                                          />
                                        ))}
                                      </div>
                                    </div>
                                  )}

                                {searchPart.state === "input-available" && (
                                  <div className="text-muted-foreground flex items-center gap-2 text-sm">
                                    <div className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
                                    Searching documentation...
                                  </div>
                                )}

                                {searchPart.state === "output-error" && (
                                  <div className="space-y-2">
                                    <h4 className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
                                      Error
                                    </h4>
                                    <div className="bg-destructive/10 text-destructive rounded-md p-3 text-sm">
                                      {searchPart.errorText}
                                    </div>
                                  </div>
                                )}
                              </div>
                            </ToolContent>
                          </Tool>
                        );
                      }
                      default:
                        return null;
                    }
                  })}
                  {message.role === "assistant" &&
                    !message.parts.some((p) => p.type === "text") &&
                    status !== "streaming" &&
                    status !== "submitted" && (
                      <Message from="assistant">
                        <MessageContent>
                          <MessageResponse className="text-muted-foreground italic">
                            No response was generated. Please try again using
                            the retry button.
                          </MessageResponse>
                        </MessageContent>
                        <MessageActions>
                          {message.id === messages.at(-1)?.id && (
                            <MessageAction
                              onClick={() => regenerate()}
                              label="Retry"
                              tooltip="Retry"
                              className="group/action cursor-pointer"
                            >
                              <RefreshCcwIcon className="text-muted-foreground group-hover/action:text-foreground size-3 transition-colors" />
                            </MessageAction>
                          )}
                        </MessageActions>
                      </Message>
                    )}
                </div>
              ))}
              {status === "submitted" && (
                <div className="flex justify-start">
                  <Loader />
                </div>
              )}
              {status === "streaming" && (
                <div className="mt-4 flex justify-start">
                  <BouncingDots />
                </div>
              )}
            </ConversationContent>
            <ConversationScrollButton />
          </Conversation>
          <PromptInput
            onSubmit={handleSubmit}
            className="mb-4 shrink-0"
            globalDrop
            multiple
          >
            <PromptInputHeader>
              <PromptInputAttachments>
                {(attachment) => <PromptInputAttachment data={attachment} />}
              </PromptInputAttachments>
            </PromptInputHeader>
            <PromptInputBody>
              <PromptInputTextarea
                onChange={(e) => setInput(e.target.value)}
                value={input}
              />
            </PromptInputBody>
            <PromptInputFooter>
              <PromptInputTools>
                <AgentModeToggle
                  mode={agentMode}
                  onModeChange={setAgentMode}
                  disabled={status === "streaming" || status === "submitted"}
                />
              </PromptInputTools>
              <Tooltip>
                <TooltipTrigger asChild>
                  <span
                    className={
                      !input || status === "submitted" || status === "streaming"
                        ? "cursor-not-allowed"
                        : undefined
                    }
                  >
                    <PromptInputSubmit
                      disabled={
                        !input ||
                        status === "submitted" ||
                        status === "streaming"
                      }
                      status={status}
                    />
                  </span>
                </TooltipTrigger>
                <TooltipContent side="top">
                  {!input
                    ? "Message requires text"
                    : status === "submitted" || status === "streaming"
                      ? "Sending..."
                      : "Send message"}
                </TooltipContent>
              </Tooltip>
            </PromptInputFooter>
          </PromptInput>
        </div>
      </div>

      <Sheet
        open={!!selectedChunk}
        onOpenChange={(open) => !open && setSelectedChunk(null)}
      >
        <SheetContent side="right" className="w-full sm:max-w-lg">
          <SheetHeader>
            <SheetTitle>Chunk Content</SheetTitle>
            <SheetDescription className="sr-only">
              View the full content of a retrieved chunk
            </SheetDescription>
            <div className="flex items-center gap-3">
              <span className="bg-muted text-muted-foreground rounded-full px-2.5 py-0.5 text-xs font-medium">
                #{(selectedChunk?.index ?? 0) + 1}
              </span>
              <span className="text-muted-foreground text-sm">
                Score: {selectedChunk?.score?.toFixed(4)}
              </span>
            </div>
          </SheetHeader>
          <div className="flex-1 overflow-y-auto px-4 pb-4">
            <p className="text-sm leading-relaxed whitespace-pre-wrap">
              {selectedChunk?.content}
            </p>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
