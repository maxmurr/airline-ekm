# ================================
# Base Stage
# ================================
FROM oven/bun:1-alpine AS base
WORKDIR /app

# ================================
# Dependencies Stage (all deps for building)
# ================================
FROM base AS deps

# Install all dependencies (cached layer)
COPY package.json bun.lock ./
RUN --mount=type=cache,target=/root/.bun/install/cache \
    bun install --frozen-lockfile

# ================================
# Production Dependencies Stage (for ops)
# ================================
FROM base AS deps-prod

# Install production dependencies only (ignore scripts to skip husky)
COPY package.json bun.lock ./
RUN --mount=type=cache,target=/root/.bun/install/cache \
    bun install --frozen-lockfile --production --ignore-scripts

# ================================
# Builder Stage
# ================================
FROM base AS builder

COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Disable telemetry during build
ENV NEXT_TELEMETRY_DISABLED=1
ENV NODE_ENV=production
ENV NEXT_SKIP_ESLINT=1
ENV SKIP_DB_PRERENDER=true

# Provide placeholder values for build-time env validation
# These are only used during build - runtime values come from K8s secrets
COPY .env.example .env

# Sentry auth token for source map upload
ARG SENTRY_AUTH_TOKEN
ENV SENTRY_AUTH_TOKEN=$SENTRY_AUTH_TOKEN

# Build the application
RUN bun --bun next build 

# ================================
# Production Runner Stage
# ================================
FROM oven/bun:1-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

# Security: Create non-root user
RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 nextjs

# Copy only necessary files from builder
COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

# Switch to non-root user
USER nextjs

EXPOSE 3000

ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

# Health check for K8s probes (backup if not using K8s probes)
HEALTHCHECK --interval=30s --timeout=10s --start-period=30s --retries=3 \
    CMD wget --no-verbose --tries=1 --spider http://localhost:3000/api/health || exit 1

CMD ["bun", "--bun", "server.js"]

# ================================
# Operations Stage (for migrations/jobs)
# ================================
FROM oven/bun:1-alpine AS ops
WORKDIR /app

ENV NODE_ENV=production

# Install Redis and poppler-utils (for pdftocairo)
RUN apk add --no-cache redis poppler-utils

# Security: Create non-root user
RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 nextjs

# Copy production dependencies and source files
COPY --from=deps-prod /app/node_modules ./node_modules
COPY --from=builder --chown=nextjs:nodejs /app/src ./src
COPY --from=builder --chown=nextjs:nodejs /app/scripts ./scripts
COPY --from=builder --chown=nextjs:nodejs /app/datasets ./datasets
COPY --from=builder --chown=nextjs:nodejs /app/drizzle.config.ts ./drizzle.config.ts
COPY --from=builder --chown=nextjs:nodejs /app/package.json ./package.json
COPY --from=builder --chown=nextjs:nodejs /app/tsconfig.json ./tsconfig.json

# Copy startup script for running Redis + OCR job
COPY --chown=nextjs:nodejs scripts/start-ops.sh ./start-ops.sh
RUN chmod +x ./start-ops.sh

USER nextjs
