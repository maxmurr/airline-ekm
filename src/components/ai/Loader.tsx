import type { HTMLAttributes } from "react";

import { cn } from "@/lib/utils";
import { Shimmer } from "./Shimmer";

export type LoaderProps = HTMLAttributes<HTMLDivElement>;

export const Loader = ({ className, ...props }: LoaderProps) => (
  <div className={cn("text-muted-foreground text-sm", className)} {...props}>
    <Shimmer>Thinking...</Shimmer>
  </div>
);
