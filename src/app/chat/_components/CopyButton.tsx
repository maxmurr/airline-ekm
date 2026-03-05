"use client";

import { useState } from "react";
import { CheckIcon, CopyIcon } from "lucide-react";
import posthog from "posthog-js";

import { MessageAction } from "@/components/ai/Message";

type CopyButtonProps = {
  text: string;
};

export function CopyButton({ text }: CopyButtonProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);

    posthog.capture("response_copied", {
      text_length: text.length,
    });
  };

  return (
    <MessageAction
      onClick={handleCopy}
      label={copied ? "Copied" : "Copy"}
      tooltip={copied ? "Copied" : "Copy"}
      className="group/action cursor-pointer"
    >
      {copied ? (
        <CheckIcon className="text-muted-foreground group-hover/action:text-foreground size-3 transition-colors" />
      ) : (
        <CopyIcon className="text-muted-foreground group-hover/action:text-foreground size-3 transition-colors" />
      )}
    </MessageAction>
  );
}
