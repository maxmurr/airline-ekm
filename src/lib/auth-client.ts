import { ssoClient } from "@better-auth/sso/client";
import { createAuthClient } from "better-auth/react";

// Get base URL from window location or fallback
const getBaseURL = () => {
  return process.env.NEXT_PUBLIC_BASE_URL ?? "http://localhost:3000";
};

export const authClient = createAuthClient({
  baseURL: getBaseURL(),
  plugins: [ssoClient()],
});

export const { useSession, signIn, signOut } = authClient;
