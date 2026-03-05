"use client";

import { useState } from "react";

import { handleMicrosoftEntraIdSignIn } from "@/lib/auth-actions";

export function MicrosoftEntraIdButton({
  callbackUrl,
}: {
  callbackUrl?: string;
}) {
  const [isLoading, setIsLoading] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setIsLoading(true);
    try {
      const formData = new FormData(e.currentTarget);
      const result = await handleMicrosoftEntraIdSignIn(formData);
      if (result?.url) {
        window.location.href = result.url;
      }
    } catch (error) {
      console.error("Sign in error:", error);
      setIsLoading(false);
    }
  }

  return (
    <form onSubmit={onSubmit}>
      <input type="hidden" name="callbackUrl" value={callbackUrl ?? "/"} />
      <button
        type="submit"
        disabled={isLoading}
        className="flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-medium text-slate-900 shadow-sm transition-all hover:bg-slate-50 disabled:opacity-50 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
      >
        <svg
          className="h-4 w-4"
          viewBox="0 0 23 23"
          fill="none"
          aria-hidden="true"
        >
          <path d="M11 0H1V11H11V0Z" fill="#F25022" />
          <path d="M22 0H12V11H22V0Z" fill="#7FBA00" />
          <path d="M11 12H1V23H11V12Z" fill="#00A4EF" />
          <path d="M22 12H12V23H22V12Z" fill="#FFB900" />
        </svg>
        {isLoading ? "Signing in..." : "Sign in with Microsoft"}
      </button>
    </form>
  );
}
