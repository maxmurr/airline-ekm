import { createEnv } from "@t3-oss/env-nextjs";
import { env as runtimeEnv } from "next-runtime-env";
import { z } from "zod";

export const env = createEnv({
  server: {
    DATABASE_URL: z.url(),
    OPENROUTER_API_KEY: z.string().min(1),
    BASE_URL: z.url().default("http://localhost:3000"),
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),
    LOG_LEVEL: z
      .enum(["trace", "debug", "info", "warn", "error", "fatal", "silent"])
      .default("info"),
    RUNPOD_RERANKER_URL: z.url(),
    REVALIDATE_SECRET: z.string().min(1),
    AUTH_SECRET_TOKEN: z.string().optional(),
    LANGFUSE_SECRET_KEY: z.string().optional(),
    LANGFUSE_PUBLIC_KEY: z.string().optional(),
    LANGFUSE_BASE_URL: z.url().default("https://us.cloud.langfuse.com"),
    // Redis configuration
    REDIS_HOST: z.string().default("localhost"),
    REDIS_PORT: z.coerce.number().int().positive().default(6379),
    // S3 configuration for page images
    AWS_ACCESS_KEY_ID: z.string().optional(),
    AWS_SECRET_ACCESS_KEY: z.string().optional(),
    AWS_REGION: z.string().default("us-east-1"),
    S3_BUCKET_NAME: z.string().optional(),
    S3_ENDPOINT: z.url().optional(), // Custom endpoint for S3-compatible services (MinIO, Backblaze, etc.)
    S3_INPUT_PREFIX: z.string().default("raw-input"),
    S3_OUTPUT_PREFIX: z.string().default("markdown"),
    S3_MARKDOWN_PREFIX: z.string().default("markdown"),
    // Authentication
    AUTH_SECRET: z.string().min(1).optional(),
    AUTH_REDIRECT_URI: z.url().optional(),
    AUTH_COOKIE_DOMAIN: z.string().optional(),
    AUTH_SKIP_STATE_CHECK: z.coerce.boolean().default(false),
    AUTH_GOOGLE_ID: z.string().min(1).optional(),
    AUTH_GOOGLE_SECRET: z.string().min(1).optional(),
    AUTH_MICROSOFT_ENTRA_ID_CLIENT_ID: z.string().min(1).optional(),
    AUTH_MICROSOFT_ENTRA_ID_CLIENT_SECRET: z.string().min(1).optional(),
    // Zitadel SSO
    ZITADEL_ISSUER: z.string().url().optional(),
    ZITADEL_CLIENT_ID: z.string().min(1).optional(),
    ZITADEL_CLIENT_SECRET: z.string().min(1).optional(),
    ENABLE_EMAIL_ARRAY: z
      .string()
      .transform((val) => val.split(",").map((v) => v.trim()))
      .optional(),

    // OCR configuration
    RUNPOD_BASE_URL: z.string().optional(),
    RUNPOD_API_KEY: z.string().optional(),
    OCR_MODEL: z.string().optional(),
    OCR_IMAGE_DPI: z.coerce.number().default(150),
    ENABLE_CACHE: z.transform((val) => val === "true"),
    // RAG domain configuration
    RAG_DOMAIN: z.enum(["aviation", "legal"]).default("aviation"),
  },
  client: {
    NEXT_PUBLIC_POSTHOG_KEY: z.string().optional(),
    NEXT_PUBLIC_POSTHOG_HOST: z.string().default("https://us.i.posthog.com"),
    NEXT_PUBLIC_BASE_URL: z.url().default("http://localhost:3000"),
  },
  experimental__runtimeEnv: {
    NEXT_PUBLIC_POSTHOG_KEY: runtimeEnv("NEXT_PUBLIC_POSTHOG_KEY") ?? "",
    NEXT_PUBLIC_POSTHOG_HOST: runtimeEnv("NEXT_PUBLIC_POSTHOG_HOST") ?? "",
    NEXT_PUBLIC_BASE_URL: runtimeEnv("NEXT_PUBLIC_BASE_URL") ?? "",
  },
  emptyStringAsUndefined: true,
  skipValidation:
    !!process.env.VITEST ||
    !!process.env.CI ||
    process.env.npm_lifecycle_event === "lint",
  isServer: typeof window === "undefined",
});
