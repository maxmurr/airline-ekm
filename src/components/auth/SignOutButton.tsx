"use client";

import { handleSignOut } from "@/lib/auth-actions";

export function SignOutButton() {
  async function onSignOut() {
    const { redirectUrl } = await handleSignOut();
    window.location.href = redirectUrl;
  }

  return (
    <button
      type="button"
      onClick={onSignOut}
      className="flex items-center gap-2 rounded-lg bg-slate-100 px-4 py-2 text-sm font-medium text-slate-700 transition-all hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
    >
      Sign out
    </button>
  );
}
