"use client";

import { useFormStatus } from "react-dom";

import { cn } from "@/lib/utils";
import { Spinner } from "./ui/Spinner";

function SearchButton({ className }: { className?: string }) {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={pending}
      className={cn(
        "border-border rounded-lg border px-4 py-2 text-sm font-medium transition-all",
        "bg-card text-foreground hover:bg-accent hover:text-accent-foreground",
        "disabled:cursor-not-allowed disabled:opacity-50",
        "flex items-center gap-2",
        className
      )}
    >
      {pending && <Spinner className="size-4" />}
      Search
    </button>
  );
}

export { SearchButton };
