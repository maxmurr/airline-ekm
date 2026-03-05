"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ChevronRightIcon,
  DatabaseIcon,
  FileTextIcon,
  MessageSquareIcon,
  SparklesIcon,
} from "lucide-react";

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/Collapsible";
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
} from "@/components/ui/Sidebar";

export function SidebarNavigation() {
  const pathname = usePathname();

  const isDataActive = pathname.startsWith("/data");
  const isChunkData = pathname === "/data/chunk";
  const isRerankData = pathname === "/data/rerank";

  const DataIcon = isChunkData
    ? FileTextIcon
    : isRerankData
      ? SparklesIcon
      : DatabaseIcon;

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <SidebarMenuButton isActive={pathname === "/chat"} asChild>
          <Link href="/chat" prefetch={true}>
            <MessageSquareIcon />
            <span>Chat</span>
          </Link>
        </SidebarMenuButton>
      </SidebarMenuItem>
      <Collapsible asChild defaultOpen={isDataActive}>
        <SidebarMenuItem>
          <CollapsibleTrigger asChild>
            <SidebarMenuButton isActive={isDataActive}>
              <DataIcon />
              <span>Data</span>
              <ChevronRightIcon className="ml-auto transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90" />
            </SidebarMenuButton>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <SidebarMenuSub>
              <SidebarMenuSubItem>
                <SidebarMenuSubButton
                  isActive={pathname === "/data/chunk"}
                  asChild
                >
                  <Link href="/data/chunk" prefetch={true}>
                    <span>Chunk</span>
                  </Link>
                </SidebarMenuSubButton>
              </SidebarMenuSubItem>
              <SidebarMenuSubItem>
                <SidebarMenuSubButton
                  isActive={pathname === "/data/rerank"}
                  asChild
                >
                  <Link href="/data/rerank" prefetch={true}>
                    <span>Rerank</span>
                  </Link>
                </SidebarMenuSubButton>
              </SidebarMenuSubItem>
            </SidebarMenuSub>
          </CollapsibleContent>
        </SidebarMenuItem>
      </Collapsible>
    </SidebarMenu>
  );
}
