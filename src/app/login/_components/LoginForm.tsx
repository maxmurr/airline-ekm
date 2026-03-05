"use client";

import { useState } from "react";

import { Button } from "@/components/ui/Button";
import { handleZitadelSignIn } from "@/lib/auth-actions";

interface LoginFormProps {
  callbackUrl?: string;
}

export function LoginForm({ callbackUrl }: LoginFormProps) {
  const [isLoadingZitadel, setIsLoadingZitadel] = useState(false);

  async function onZitadelSignIn(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setIsLoadingZitadel(true);
    try {
      const formData = new FormData(e.currentTarget);
      const result = await handleZitadelSignIn(formData);
      console.log("Zitadel sign in result:", result);
      if (result?.url) {
        console.log("Redirecting to:", result.url);
        window.location.href = result.url;
      } else {
        console.error("No URL returned from sign in");
        setIsLoadingZitadel(false);
      }
    } catch (error) {
      console.error("Zitadel sign in error:", error);
      alert(
        `Failed to sign in with Zitadel: ${error instanceof Error ? error.message : "Unknown error"}`
      );
      setIsLoadingZitadel(false);
    }
  }

  return (
    <div className="w-full max-w-md space-y-8 rounded-xl border bg-white p-8 shadow-lg dark:border-slate-800 dark:bg-slate-950">
      <div className="space-y-2 text-center">
        <h1 className="text-3xl font-bold tracking-tight">Welcome</h1>
        <p className="text-muted-foreground text-sm">
          Sign in to access Airline Assistant
        </p>
      </div>
      <div className="space-y-4">
        <form onSubmit={onZitadelSignIn}>
          <input type="hidden" name="callbackUrl" value={callbackUrl ?? "/"} />
          <Button
            type="submit"
            className="w-full"
            variant="outline"
            size="lg"
            disabled={isLoadingZitadel}
          >
            {isLoadingZitadel ? "Signing in..." : "Sign in"}
          </Button>
        </form>
      </div>
      <div className="text-muted-foreground text-center text-xs">
        <p>
          By signing in, you agree to our terms of service and privacy policy
        </p>
      </div>
    </div>
  );
}
