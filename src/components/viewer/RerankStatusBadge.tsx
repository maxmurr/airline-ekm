import { CheckCircleIcon, MinusCircleIcon, XCircleIcon } from "lucide-react";

import { type RerankStatus } from "@/lib/types";

type RerankStatusBadgeProps = {
  status: RerankStatus;
};

export function RerankStatusBadge({ status }: RerankStatusBadgeProps) {
  if (status === "approved") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-green-600/40 bg-green-100 px-2 py-0.5 text-xs font-medium text-green-700 dark:border-green-500/30 dark:bg-green-500/20 dark:text-green-300">
        <CheckCircleIcon className="h-3 w-3" />
        Approved
      </span>
    );
  }
  if (status === "rejected") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-red-600/40 bg-red-100 px-2 py-0.5 text-xs font-medium text-red-700 dark:border-red-500/30 dark:bg-red-500/20 dark:text-red-300">
        <XCircleIcon className="h-3 w-3" />
        Rejected
      </span>
    );
  }
  return (
    <span className="bg-muted/20 text-muted-foreground border-border inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium">
      <MinusCircleIcon className="h-3 w-3" />
      Not Passed
    </span>
  );
}
