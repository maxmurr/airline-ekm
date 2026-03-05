import * as Sentry from "@sentry/nextjs";
import { registerOTel } from "@vercel/otel";
import { LangfuseExporter } from "langfuse-vercel";

export async function register() {
  const isProduction = process.env.NODE_ENV === "production";
  if (
    isProduction &&
    process.env.LANGFUSE_SECRET_KEY &&
    process.env.LANGFUSE_PUBLIC_KEY
  ) {
    registerOTel({
      serviceName: "airline-rag",
      traceExporter: new LangfuseExporter({
        secretKey: process.env.LANGFUSE_SECRET_KEY,
        publicKey: process.env.LANGFUSE_PUBLIC_KEY,
        baseUrl:
          process.env.LANGFUSE_BASE_URL ?? "https://us.cloud.langfuse.com",
      }),
      instrumentations: [],
    });
  }

  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("../sentry.server.config");
  }

  if (process.env.NEXT_RUNTIME === "edge") {
    await import("../sentry.edge.config");
  }
}

export const onRequestError = Sentry.captureRequestError;
