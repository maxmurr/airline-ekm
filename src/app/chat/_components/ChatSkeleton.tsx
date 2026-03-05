"use client";

import { ClockFadingIcon } from "lucide-react";

import {
  PromptInput,
  PromptInputBody,
  PromptInputFooter,
  PromptInputHeader,
  PromptInputSubmit,
  PromptInputTextarea,
  PromptInputTools,
} from "@/components/ai/PromptInput";
import { TopBar } from "@/components/layouts/TopBar";

export function ChatSkeleton() {
  return (
    <>
      <TopBar showSidebar={true} title="Chat" />
      <div className="relative mx-auto flex min-h-0 w-full max-w-4xl flex-1 flex-col p-6">
        <div className="flex min-h-0 flex-1 flex-col">
          {/* Empty conversation area */}
          <div className="min-h-0 flex-1" />

          {/* Static input area with actual components */}
          <PromptInput className="mb-4 shrink-0" onSubmit={() => {}}>
            <PromptInputHeader />
            <PromptInputBody>
              <PromptInputTextarea disabled />
            </PromptInputBody>
            <PromptInputFooter>
              <PromptInputTools>
                <button
                  type="button"
                  disabled
                  className="text-muted-foreground flex size-9 items-center justify-center rounded-full disabled:pointer-events-none disabled:opacity-50"
                >
                  <ClockFadingIcon className="size-5" />
                </button>
              </PromptInputTools>
              <PromptInputSubmit disabled status="ready" />
            </PromptInputFooter>
          </PromptInput>
        </div>
      </div>
    </>
  );
}
