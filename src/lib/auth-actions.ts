"use server";

import { headers } from "next/headers";

import { env } from "@/env";
import { auth } from "@/lib/auth";

export async function handleSignOut(): Promise<{ redirectUrl: string }> {
  const headersList = await headers();

  // Get current session before signing out
  const session = await auth.api.getSession({
    headers: headersList,
  });

  // Sign out locally first
  await auth.api.signOut({
    headers: headersList,
  });

  if (session?.user?.id) {
    try {
      const logoutUrl = new URL(`${env.ZITADEL_ISSUER}/oidc/v1/end_session`);

      logoutUrl.searchParams.set(
        "post_logout_redirect_uri",
        `${env.BASE_URL}/login`
      );

      logoutUrl.searchParams.set("client_id", env.ZITADEL_CLIENT_ID ?? "");

      return { redirectUrl: logoutUrl.toString() };
    } catch (error) {
      console.error("Error checking provider for logout:", error);
    }
  }

  return { redirectUrl: "/login" };
}

export async function handleGoogleSignIn(formData: FormData) {
  try {
    const callbackUrl = formData.get("callbackUrl") as string | null;
    const redirectUrl = env.AUTH_REDIRECT_URI ?? callbackUrl ?? "/";

    const response = await auth.api.signInSocial({
      body: {
        provider: "google",
        callbackURL: redirectUrl,
      },
    });

    if (!response?.url) {
      throw new Error("No OAuth URL returned from provider");
    }

    // Return the URL for client-side redirect
    return { url: response.url };
  } catch (error) {
    console.error("Error in handleGoogleSignIn:", error);
    throw new Error(
      `Failed to initiate Google sign in: ${error instanceof Error ? error.message : "Unknown error"}`
    );
  }
}

export async function handleMicrosoftEntraIdSignIn(formData: FormData) {
  try {
    const callbackUrl = formData.get("callbackUrl") as string | null;
    const redirectUrl = env.AUTH_REDIRECT_URI ?? callbackUrl ?? "/";

    const response = await auth.api.signInSocial({
      body: {
        provider: "microsoft",
        callbackURL: redirectUrl,
      },
    });

    if (!response?.url) {
      throw new Error("No OAuth URL returned from provider");
    }

    // Return the URL for client-side redirect
    return { url: response.url };
  } catch (error) {
    console.error("Error in handleMicrosoftEntraIdSignIn:", error);
    throw new Error(
      `Failed to initiate Microsoft sign in: ${error instanceof Error ? error.message : "Unknown error"}`
    );
  }
}

export async function handleZitadelSignIn(formData: FormData) {
  try {
    const callbackUrl = formData.get("callbackUrl") as string | null;
    const redirectUrl = env.AUTH_REDIRECT_URI ?? callbackUrl ?? "/";

    const response = await auth.api.signInSocial({
      body: {
        provider: "zitadel",
        callbackURL: redirectUrl,
      },
    });

    if (!response?.url) {
      throw new Error("No OAuth URL returned from provider");
    }

    // Return the URL for client-side redirect
    return { url: response.url };
  } catch (error) {
    console.error("Error in handleZitadelSignIn:", error);
    throw new Error(
      `Failed to initiate Zitadel sign in: ${error instanceof Error ? error.message : "Unknown error"}`
    );
  }
}

// Helper function to validate email whitelist after OAuth callback
export async function validateEmailWhitelist(userId: string, email: string) {
  const enableEmail = env.ENABLE_EMAIL_ARRAY ?? [];

  // If no whitelist is configured, allow all
  if (enableEmail.length === 0) {
    return true;
  }

  // Check if email is in whitelist
  if (!enableEmail.includes(email)) {
    // Delete user and associated records if not whitelisted
    // await db.delete(sessions).where(eq(sessions.userId, userId));
    // await db.delete(accounts).where(eq(accounts.userId, userId));
    // await db.delete(users).where(eq(users.id, userId));
    return false;
  }

  return true;
}
