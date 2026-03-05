"use client";

import { useEffect, useState } from "react";
import posthog from "posthog-js";
import { PostHogProvider as PHProvider, usePostHog } from "posthog-js/react";

import { env } from "@/env";
import { useSession } from "@/lib/auth-client";

// Use reverse proxy to bypass ad blockers
const POSTHOG_HOST = "/ingest";
const POSTHOG_UI_HOST = "https://us.i.posthog.com";

function PostHogIdentify() {
  const { data: session } = useSession();
  const ph = usePostHog();

  useEffect(() => {
    if (session?.user?.id) {
      ph.identify(session.user.id, {
        email: session.user.email,
        name: session.user.name,
      });
    } else {
      ph.reset();
    }
  }, [session, ph]);

  return null;
}

export function PostHogProvider({ children }: { children: React.ReactNode }) {
  const [isInitialized, setIsInitialized] = useState(false);

  const posthogKey = env.NEXT_PUBLIC_POSTHOG_KEY;

  useEffect(() => {
    if (!posthogKey || isInitialized) return;

    posthog.init(posthogKey, {
      api_host: POSTHOG_HOST,
      ui_host: POSTHOG_UI_HOST,
      capture_pageview: true,
      capture_pageleave: true,
      persistence: "localStorage+cookie",
      loaded: () => {
        setIsInitialized(true);
      },
    });
  }, [isInitialized]);

  if (!posthogKey) {
    return <>{children}</>;
  }

  return (
    <PHProvider client={posthog}>
      {isInitialized && <PostHogIdentify />}
      {children}
    </PHProvider>
  );
}
