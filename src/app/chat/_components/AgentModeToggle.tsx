"use client";

import { ClockFadingIcon } from "lucide-react";
import posthog from "posthog-js";

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/Tooltip";
import { cn } from "@/lib/utils";

export type AgentMode = "full" | "minimal";

type AgentModeToggleProps = {
  mode: AgentMode;
  onModeChange: (mode: AgentMode) => void;
  disabled?: boolean;
};

export function AgentModeToggle({
  mode,
  onModeChange,
  disabled,
}: AgentModeToggleProps) {
  const isActive = mode === "full";

  const handleModeChange = () => {
    const newMode = isActive ? "minimal" : "full";
    onModeChange(newMode);
    posthog.capture("agent_mode_changed", {
      previous_mode: mode,
      new_mode: newMode,
    });
  };

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          onClick={handleModeChange}
          disabled={disabled}
          className={cn(
            "flex size-9 items-center justify-center rounded-full transition-colors",
            "text-muted-foreground hover:bg-muted hover:text-foreground",
            "disabled:pointer-events-none disabled:opacity-50",
            isActive &&
              "bg-blue-500/15 text-blue-600 dark:bg-blue-500/20 dark:text-blue-400"
          )}
        >
          <ClockFadingIcon className="size-5" />
          <span className="sr-only">Extended</span>
        </button>
      </TooltipTrigger>
      <TooltipContent side="top">Extended</TooltipContent>
    </Tooltip>
  );
}
