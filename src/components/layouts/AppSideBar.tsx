import { Suspense } from "react";
import { headers } from "next/headers";
import Link from "next/link";
import { UserIcon } from "lucide-react";

import { SignInButton } from "@/components/auth/SignInButton";
import { SignOutButton } from "@/components/auth/SignOutButton";
import { SidebarNavigation } from "@/components/layouts/SidebarNavigation";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
} from "@/components/ui/Sidebar";
import { env } from "@/env";
import { auth } from "@/lib/auth";

async function UserProfile() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  return (
    <div className="flex min-w-0 items-center gap-2">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-200 dark:bg-slate-700">
          <UserIcon className="h-4 w-4" />
        </div>
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <span className="truncate text-sm font-medium">
            {session?.user?.name ?? "User"}
          </span>
          <span className="text-muted-foreground truncate text-xs">
            {session?.user?.email ?? ""}
          </span>
        </div>
      </div>
      <div className="shrink-0">
        {session ? <SignOutButton /> : <SignInButton />}
      </div>
    </div>
  );
}

export function AppSideBar() {
  const baseUrl = env.NEXT_PUBLIC_BASE_URL;

  return (
    <Sidebar>
      <SidebarHeader className="flex h-16 border-b p-0">
        <div className="h-full">
          <Link
            href="/"
            prefetch={true}
            className="flex h-full items-center gap-0 px-4"
          >
            <span className="text-sm font-semibold">Document Assistant</span>
            <span className="hidden">{process.env.NEXT_PUBLIC_BASE_URL}</span>
            <span className="hidden">{baseUrl}</span>
          </Link>
        </div>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Navigation</SidebarGroupLabel>
          <SidebarGroupContent>
            {/* Client component for pathname-based active states */}
            <SidebarNavigation />
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter className="border-t p-4">
        {/* Dynamic content wrapped in Suspense with fallback UI */}
        <Suspense
          fallback={
            <div className="flex min-w-0 items-center gap-2">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-200 dark:bg-slate-700">
                <UserIcon className="h-4 w-4" />
              </div>
              <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
                <span className="truncate text-sm font-medium">Loading...</span>
              </div>
            </div>
          }
        >
          <UserProfile />
        </Suspense>
      </SidebarFooter>
    </Sidebar>
  );
}
