import { createHmac } from "crypto";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

import { env } from "./env";

const AUTH_COOKIE_NAME = "auth_session";

function getSessionValue(token: string): string {
  return createHmac("sha256", token).update("session").digest("hex");
}

export function proxy(request: NextRequest) {
  const authToken = env.AUTH_SECRET_TOKEN;
  if (!authToken) {
    return NextResponse.next();
  }

  const expectedSessionValue = getSessionValue(authToken);
  const { pathname, searchParams } = request.nextUrl;

  if (pathname.startsWith("/api/health")) {
    return NextResponse.next();
  }

  if (pathname === "/auth") {
    const token = searchParams.get("token");
    if (token === authToken) {
      const redirectUrl = searchParams.get("redirect") ?? "/chat";
      const response = NextResponse.redirect(new URL(redirectUrl, request.url));
      response.cookies.set(AUTH_COOKIE_NAME, expectedSessionValue, {
        httpOnly: true,
        secure: env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: 60 * 60 * 24 * 30,
      });
      return response;
    }
    return new Response("Invalid token", { status: 401 });
  }

  if (pathname === "/logout") {
    const response = NextResponse.redirect(new URL("/auth", request.url));
    response.cookies.delete(AUTH_COOKIE_NAME);
    return response;
  }

  const authCookie = request.cookies.get(AUTH_COOKIE_NAME);
  if (
    authCookie?.value !== expectedSessionValue &&
    pathname !== "/api/chat/completions"
  ) {
    return new Response("Unauthorized", { status: 401 });
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    // Match all routes except static files and Next.js internals
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
