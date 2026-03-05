import type { ReactNode } from "react";

import { SidebarTrigger } from "@/components/ui/Sidebar";
import { RerankerStatusBadge } from "./RerankerStatusBadge";
import { ThemeToggle } from "./ThemeToggle";

export function TopBar({
  showSidebar,
  title,
  actions,
}: {
  showSidebar: boolean;
  title: string;
  actions?: ReactNode;
}) {
  return (
    <div className="relative flex h-16 items-center justify-between border-b px-3">
      {showSidebar && <SidebarTrigger className="transition-none" />}
      <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between px-3">
        <div className="flex items-center gap-8">
          <h1 className="text-lg font-bold sm:text-xl lg:text-2xl">{title}</h1>
        </div>
        {actions && <div className="flex items-center gap-2">{actions}</div>}
      </div>
      <div className="flex items-center gap-2">
        <RerankerStatusBadge />
        <ThemeToggle />
      </div>
    </div>
  );
}
