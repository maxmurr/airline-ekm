"use client";

import { CheckCircle2Icon, LoaderCircleIcon, XCircleIcon } from "lucide-react";

import { Badge } from "@/components/ui/Badge";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/Tooltip";
import { cn } from "@/lib/utils";
import { useRerankerHealth } from "./RerankerHealthContext";

const statusConfig = {
  checking: {
    label: "Checking",
    icon: LoaderCircleIcon,
    iconClassName: "animate-spin text-muted-foreground",
    badgeClassName: "border-muted-foreground/30",
    tooltip: "Checking reranker service status...",
  },
  up: {
    label: "Online",
    icon: CheckCircle2Icon,
    iconClassName: "text-green-600 dark:text-green-500",
    badgeClassName: "border-green-600/30 dark:border-green-500/30",
    tooltip:
      "Reranker is online. Search results will be intelligently reranked for better relevance.",
  },
  down: {
    label: "Offline",
    icon: XCircleIcon,
    iconClassName: "text-amber-600 dark:text-amber-500",
    badgeClassName: "border-amber-600/30 dark:border-amber-500/30",
    tooltip:
      "Reranker is offline. Search still works using hybrid ranking (BM25 + vector similarity).",
  },
} as const;

export function RerankerStatusBadge() {
  const { status } = useRerankerHealth();
  const config = statusConfig[status];
  const Icon = config.icon;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Badge
          variant="outline"
          className={cn("cursor-help gap-1.5", config.badgeClassName)}
        >
          <Icon className={cn("size-3.5", config.iconClassName)} />
          <span className="text-xs">Reranker: {config.label}</span>
        </Badge>
      </TooltipTrigger>
      <TooltipContent side="bottom" className="max-w-64">
        {config.tooltip}
      </TooltipContent>
    </Tooltip>
  );
}
