import { PostHog } from "posthog-node";

import { env } from "@/env";

let posthogClient: PostHog | null = null;

export function getPostHogClient() {
  if (!posthogClient) {
    const key = env.NEXT_PUBLIC_POSTHOG_KEY;
    if (!key) {
      throw new Error("NEXT_PUBLIC_POSTHOG_KEY is not set");
    }
    posthogClient = new PostHog(key, {
      host: env.NEXT_PUBLIC_POSTHOG_HOST,
      flushAt: 1,
      flushInterval: 0,
    });
  }
  return posthogClient;
}

export async function shutdownPostHog() {
  if (posthogClient) {
    await posthogClient.shutdown();
  }
}
