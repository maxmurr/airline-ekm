import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { genericOAuth } from "better-auth/plugins";

import { env } from "@/env";
import { db } from "@/server/db";
import {
  accounts,
  sessions,
  ssoProvider,
  users,
  verification,
} from "@/server/db/schema";

export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: {
      user: users,
      session: sessions,
      account: accounts,
      verification: verification,
      ssoProvider: ssoProvider,
    },
  }),
  baseURL: env.AUTH_REDIRECT_URI ?? env.BASE_URL,
  secret: env.AUTH_SECRET,
  trustedOrigins: [env.AUTH_REDIRECT_URI ?? env.BASE_URL],
  plugins: [
    genericOAuth({
      config: [
        {
          providerId: "zitadel",
          clientId: env.ZITADEL_CLIENT_ID ?? "",
          clientSecret: env.ZITADEL_CLIENT_SECRET ?? "",
          authorizationUrl: `${env.ZITADEL_ISSUER}/oauth/v2/authorize`,
          tokenUrl: `${env.ZITADEL_ISSUER}/oauth/v2/token`,
          scopes: ["openid", "profile", "email"],
          getUserInfo: async (tokens: {
            accessToken?: string;
            idToken?: string;
          }) => {
            // Try to fetch from userinfo endpoint if access token is available
            if (tokens.accessToken) {
              try {
                const response = await fetch(
                  `${env.ZITADEL_ISSUER}/oidc/v1/userinfo`,
                  {
                    headers: {
                      Authorization: `Bearer ${tokens.accessToken}`,
                    },
                  }
                );
                if (response.ok) {
                  const data = (await response.json()) as {
                    sub: string;
                    email?: string;
                    email_verified?: boolean;
                    name?: string;
                    given_name?: string;
                    family_name?: string;
                    picture?: string;
                    preferred_username?: string;
                  };
                  const fullName =
                    `${data.given_name ?? ""} ${data.family_name ?? ""}`.trim();
                  const displayName =
                    data.name ?? (fullName || data.preferred_username) ?? "";
                  return {
                    id: data.sub,
                    email: data.email ?? data.preferred_username ?? "",
                    name: displayName,
                    image: data.picture,
                    emailVerified: data.email_verified ?? false,
                  };
                }
              } catch (error) {
                console.error("Failed to fetch userinfo:", error);
              }
            }
            // Fallback: decode ID token to extract user info
            if (tokens.idToken) {
              try {
                const parts = tokens.idToken.split(".");
                if (parts.length === 3 && parts[1]) {
                  const payload = JSON.parse(
                    Buffer.from(parts[1], "base64url").toString("utf-8")
                  ) as {
                    sub: string;
                    email?: string;
                    email_verified?: boolean;
                    name?: string;
                    given_name?: string;
                    family_name?: string;
                    picture?: string;
                    preferred_username?: string;
                  };
                  const fullName =
                    `${payload.given_name ?? ""} ${payload.family_name ?? ""}`.trim();
                  const displayName =
                    payload.name ??
                    (fullName || payload.preferred_username) ??
                    "";
                  return {
                    id: payload.sub,
                    email: payload.email ?? payload.preferred_username ?? "",
                    name: displayName,
                    image: payload.picture,
                    emailVerified: payload.email_verified ?? false,
                  };
                }
              } catch (error) {
                console.error("Failed to decode ID token:", error);
              }
            }
            throw new Error("No token available to extract user info");
          },
        },
      ],
    }),
  ],

  advanced: {
    cookiePrefix: "better-auth",
    defaultCookieAttributes: {
      sameSite: "lax",
      secure: env.NODE_ENV === "production",
      httpOnly: true,
      path: "/",
      domain:
        env.NODE_ENV === "development"
          ? "localhost"
          : (env.AUTH_COOKIE_DOMAIN ?? undefined),
    },
    useSecureCookies: env.NODE_ENV === "production",
  },
  session: {
    expiresIn: 60 * 60 * 24 * 30, // 30 days
    updateAge: 60 * 60 * 24, // 24 hours
  },
  account: {
    accountLinking: {
      enabled: true,
      trustedProviders: ["google", "microsoft", "zitadel"],
    },
    // Skip state cookie check in development due to localhost cookie limitations
    // Can also be enabled in production via AUTH_SKIP_STATE_CHECK if needed (less secure)
    skipStateCookieCheck:
      env.NODE_ENV === "development" || env.AUTH_SKIP_STATE_CHECK,
  },
  socialProviders: {
    google: {
      clientId: env.AUTH_GOOGLE_ID ?? "",
      clientSecret: env.AUTH_GOOGLE_SECRET ?? "",
      enabled: !!env.AUTH_GOOGLE_ID && !!env.AUTH_GOOGLE_SECRET,
      accessType: "offline",
      prompt: "consent",
    },
    microsoft: {
      clientId: env.AUTH_MICROSOFT_ENTRA_ID_CLIENT_ID ?? "",
      clientSecret: env.AUTH_MICROSOFT_ENTRA_ID_CLIENT_SECRET ?? "",
      enabled:
        !!env.AUTH_MICROSOFT_ENTRA_ID_CLIENT_ID &&
        !!env.AUTH_MICROSOFT_ENTRA_ID_CLIENT_SECRET,
      tenantId: "common",
      // Explicitly request email and profile scopes
      scopes: ["openid", "profile", "email", "User.Read"],
      // Custom user info mapping for Microsoft
      // getUserInfo: async (token) => {
      //   const response = await fetch("https://graph.microsoft.com/v1.0/me", {
      //     headers: {
      //       Authorization: `Bearer ${token.accessToken}`,
      //     },
      //   });
      //   const data = (await response.json()) as {
      //     id: string;
      //     mail?: string;
      //     userPrincipalName?: string;
      //     displayName?: string;
      //   };

      //   const email = data.mail ?? data.userPrincipalName ?? "";

      //   return {
      //     user: {
      //       id: data.id,
      //       email,
      //       name: data.displayName,
      //       image: undefined,
      //       emailVerified: true,
      //     },
      //     data,
      //   };
      // },
    },
  },
  // user: {
  //   additionalFields: {
  //     emailVerified: {
  //       type: "boolean",
  //       required: false,
  //       defaultValue: false,
  //     },
  //   },
  // },
  // databaseHooks: {
  //   user: {
  //     create: {
  //       before: async (user) => {
  //         const enableEmail = env.ENABLE_EMAIL_ARRAY ?? [];
  //         if (!enableEmail.includes(user.email) && enableEmail.length > 0) {
  //           throw new APIError(422, {
  //             message: "Your email is not allowed to access this application.",
  //           });
  //         }
  //         return { data: user };
  //       },
  //     },
  //   },
  //   session: {
  //     create: {
  //       before: async (session) => {
  //         const user = await db.query.users.findFirst({
  //           where: (users, { eq }) => eq(users.id, session.userId),
  //         });

  //         if (!user) {
  //           throw new APIError(404, {
  //             message: "User not found.",
  //           });
  //         }

  //         const enableEmail = env.ENABLE_EMAIL_ARRAY ?? [];
  //         if (!enableEmail.includes(user.email) && enableEmail.length > 0) {
  //           throw new APIError(403, {
  //             message: "Your email is not allowed to access this application.",
  //           });
  //         }

  //         return { data: session };
  //       },
  //     },
  //   },
  // },
});

export type Session = typeof auth.$Infer.Session;
