"use client";

import { useState } from "react";

import { handleZitadelSignIn } from "@/lib/auth-actions";

export function SignInButton() {
  const [isLoading, setIsLoading] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setIsLoading(true);
    try {
      const formData = new FormData(e.currentTarget);
      const result = await handleZitadelSignIn(formData);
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
      <input type="hidden" name="callbackUrl" value="/" />
      <button
        type="submit"
        disabled={isLoading}
        className="flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-medium text-slate-900 shadow-sm transition-all hover:bg-slate-50 disabled:opacity-50 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
      >
        {isLoading ? "Signing in..." : "Sign in"}
      </button>
    </form>
  );
}
