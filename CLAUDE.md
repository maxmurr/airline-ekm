# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
# Development
bun run dev          # Start development server with Turbopack
bun run build        # Production build
bun run start        # Start production server

# Code quality
bun run lint         # Run ESLint
bun run lint:fix     # Run ESLint with auto-fix
bun run check        # Run lint and typecheck together
bun run typecheck    # Run TypeScript type checking
bun run format:check # Check code formatting with Prettier
bun run format:write # Format code with Prettier
bun run test:unit    # Run unit tests with Bun

# Evaluation (Evalite)
bun run eval:dev     # Watch mode for evals
bun run eval:ui      # Serve eval UI
bun run eval:ci      # Run evals with 70% threshold

# Database & Services
docker compose up -d         # Start ParadeDB (PostgreSQL) and Redis
bun run db:generate          # Generate Drizzle migrations
bun run db:migrate           # Run migrations
bun run db:studio            # Open Drizzle Studio
bun run db:reset             # Drop all tables and enums

# Data pipeline
bun run db:embed     # Process datasets, generate embeddings, and revalidate cache

# PDF OCR Pipeline (scripts/pdf-ocr.ts)
bun scripts/pdf-ocr.ts --save-images           # Convert PDFs from S3 to markdown with OCR
bun scripts/pdf-ocr.ts --save-images --no-parallel  # Force sequential rendering (debugging)
# See docs/pdf-parallel-rendering.md for detailed documentation

# PDF Split Utility (scripts/split-pdf-example.ts)
bun run input:split document.pdf 10                        # Split PDF into 10-page batches
bun run input:split document.pdf 20 --upload-s3            # Split and upload to S3
bun run input:split document.pdf 10 --range 100-200        # Extract pages 100-200, split into 10-page batches
bun run input:split document.pdf 101 --range 100-200       # Extract pages 100-200 as single file

# Markdown Split Utility (scripts/split-markdown-example.ts)
bun run input:split-md datasets/A350_FCTM_img.md 1000   # Split markdown into 1000-page batches
bun run input:split-md datasets/tesla-manual.md 500     # Split markdown into 500-page batches

# Docker (multi-target build)
docker build --target runner -t airline-rag:latest .      # Production app (~300MB)
docker build --target ops -t airline-rag-ops:latest .     # Migrations/embedding (~1.5GB)
```

## Prerequisites

- **Git LFS** required for dataset files (`datasets/A350_*.md`). Run `git lfs pull` if files appear as pointers.
- **ParadeDB** (PostgreSQL with pgvector + pg_search) via `docker compose up -d`
- **Redis** (for BullMQ queue processing in OCR jobs) via `docker compose up -d`
- **poppler-utils** (for PDF to image conversion with parallel rendering) - included in ops Docker image
  - Provides `pdftocairo` (render) and `pdfinfo` (page detection)
  - Install: `apt-get install poppler-utils` (Linux) or `brew install poppler` (macOS)

## Git Hooks

This project uses Husky with pre-commit hooks that run `lint-staged` and `typecheck`.

**For WIP commits** (saving progress without passing checks):

```bash
git commit --no-verify -m "wip: your message"
```

**Recommended workflow:**

1. Use `--no-verify` for WIP commits during development
2. When feature is complete, squash WIP commits: `git rebase -i`
3. Final commit runs hooks normally to ensure code quality

## Development Workflow

**Always use `bun`, not `npm`.**

```sh
# 1. Make changes

# 2. Typecheck (fast)
bun run typecheck

# 3. Run tests
bun run test -- -t "test name"      # Single suite
bun run test:file -- "glob"         # Specific files

# 4. Lint before committing
bun run lint:file -- "file1.ts"     # Specific files
bun run lint                        # All files

# 5. Before creating PR
bun run lint:claude && bun run test
```

## Architecture

This is a RAG (Retrieval-Augmented Generation) application for airline documentation (A350 FCTM/FCOM manuals).

### Search Pipeline

The hybrid search system in `src/server/search/` combines three retrieval methods:

1. **BM25** (`bm25.ts`) - Keyword search using ParadeDB's pg_search extension with `@@@` operator
2. **Vector** (`embeddings.ts`) - Semantic search using pgvector with cosine similarity, embeddings generated via OpenRouter's `baai/bge-m3` model (1024 dimensions)
3. **Hybrid** (`hybrid.ts`) - Combines BM25 and vector results using Reciprocal Rank Fusion (RRF, k=60), with LLM reranking via RunPod (mxbai-rerank-large-v2)

### Data Flow

1. Markdown files in `datasets/` are loaded and cleaned (`chunks.ts` - removes airline-specific strings/patterns)
2. Text is split using `chunkdown` library with 2000 char chunks
3. Chunks are embedded and stored in PostgreSQL with both vector index (HNSW) and BM25 index
4. Search queries run both methods in parallel, results merged via RRF

### Database

Uses ParadeDB image (PostgreSQL with pgvector + pg_search extensions). Schema in `src/server/db/schema.ts`:

- `embeddings` - Chunks with vector embeddings, dual-indexed for HNSW and BM25

### Key Tech Stack

- **Runtime**: Bun
- **Framework**: Next.js 16 with App Router, React Compiler, typed routes
- **Database**: Drizzle ORM with PostgreSQL
- **AI**: Vercel AI SDK with OpenRouter provider, AI SDK DevTools in development
- **Environment**: Type-safe env via `@t3-oss/env-nextjs` (see `src/env.ts`)

### AI Provider Pattern

The `src/server/ai/provider.ts` uses a custom provider pattern:

- Wraps OpenRouter models with middleware (devtools in dev)
- Exposes named models: `chat-model` (Qwen3-VL-30B), `embedding-model` (BGE-M3), `reranker`
- Reranker uses RunPod-hosted mxbai-rerank-large-v2 model
- Chat agents in `src/server/ai/agents/`: `airline.ts` (full), `airline-minimal.ts` (lightweight)

### Caching

Uses Next.js 16's `"use cache"` directive with on-demand revalidation:

| Resource         | Duration  | Tag              | Location                            |
| ---------------- | --------- | ---------------- | ----------------------------------- |
| Chunks service   | `hours`   | `chunks`         | `src/lib/services/chunks.server.ts` |
| Reranker         | `hours`   | `reranker-agent` | `src/server/ai/agents/reranker.ts`  |
| Hybrid search    | `minutes` | `search`         | `src/server/search/hybrid.ts`       |
| Query embeddings | `days`    | `embeddings`     | `src/server/search/embeddings.ts`   |

Cache revalidation: `POST /api/revalidate` with `{ secret, tags? }` - automatically called after `bun run db:embed`

### Server-Side Data Access

Server-side services (`src/lib/services/*.server.ts`) call data access functions directly instead of HTTP APIs for better performance:

- `chunks.server.ts` → `searchChunks()`, `getAllChunks()` from `src/server/search/` and `src/server/data-access/`

This avoids HTTP overhead and authentication complexity for internal server-side calls.

### User Feedback

User feedback is collected via Langfuse scores linked to traces. When users click thumbs up/down in the chat interface, feedback is sent directly to Langfuse with:

- `traceId`: Links feedback to the specific AI interaction
- `name`: "user-feedback"
- `value`: 1 (positive) or 0 (negative)
- `comment`: Optional details with category prefix for negative feedback (e.g., `[incorrect] Details here`)

Feedback is only available in production when Langfuse is configured. View feedback in the Langfuse dashboard.

### Routes

**Pages:**

- `/` - Redirects to `/chat`
- `/chat` - RAG chat interface
- `/data/chunk` - Browse and search chunks without reranking
- `/data/rerank` - Browse and search chunks with LLM reranking

**API Endpoints (Route Handlers):**

- `/api/health` - Health check endpoint (GET)
- `/api/health/stream` - Server-Sent Events health stream (GET)
- `/api/chat` - Chat with full agent (POST, tools enabled)
- `/api/chat/minimal` - Chat with minimal agent (POST, context-injection only)
- `/api/revalidate` - Cache revalidation endpoint (POST)

### Utility Scripts

**Markdown Helper** (`scripts/utils/markdown-helper.ts`):

The `splitMarkdownByPageCount` function splits large markdown files into smaller batches based on `<page_count>N</page_count>` tags:

```typescript
import { splitMarkdownByPageCount } from "./scripts/utils/markdown-helper";

// Basic usage - split into 1000-page batches
const results = await splitMarkdownByPageCount({
  inputPath: "datasets/A350_FCTM_img.md",
  batchSize: 1000,
  outputDir: "tmp", // Optional, defaults to "tmp"
});
```

**Features**:

- Splits markdown files by `<page_count>N</page_count>` tags
- Creates nested folder `tmp/{filename}-splits/` for all split files
- Naming: `{original-filename}-{startPage}-{endPage}.md`
- Cleans split folder before processing
- Returns metadata: local path, page range, page count
- Memory-efficient: reads file once, processes sequentially
- Error handling: validates inputs, handles file system errors

**Use Cases**:

- Splitting large OCR-generated markdown files
- Creating page-based batches for processing pipelines
- Organizing manuals into smaller, manageable chunks

**PDF Helper** (`scripts/utils/pdf-helper.ts`):

The `splitPdf` function splits large PDFs into smaller batches based on page ranges:

```typescript
import { splitPdf } from "./scripts/utils/pdf-helper";

// Basic usage - split entire PDF into 10-page batches
const results = await splitPdf({
  inputPath: "/path/to/document.pdf",
  batchSize: 10,
  outputDir: "tmp", // Optional, defaults to "tmp"
});

// Extract specific page range (100-200), then split into 10-page batches
const rangeResults = await splitPdf({
  inputPath: "/path/to/document.pdf",
  batchSize: 10,
  pageRange: { start: 100, end: 200 }, // Extract only pages 100-200
});

// Extract specific range as a single file (no splitting)
const singleFile = await splitPdf({
  inputPath: "/path/to/document.pdf",
  batchSize: 101, // Larger than range = single file
  pageRange: { start: 100, end: 200 },
});

// With S3 upload
const resultsWithS3 = await splitPdf({
  inputPath: "/path/to/document.pdf",
  batchSize: 10,
  pageRange: { start: 100, end: 200 },
  uploadToS3: true, // Uploads to S3_INPUT_PREFIX/ (e.g., raw-input/)
});
```

**Features**:

- Splits PDFs into batches (e.g., 100-page PDF → 10-page chunks)
- **NEW**: Optional page range extraction - process only specific pages (e.g., pages 100-200)
- Saves to `tmp/` directory (cleaned before splitting)
- Naming: `{original-filename}-{startPage}-{endPage}.pdf`
- Optional S3 upload to `${S3_INPUT_PREFIX}/{split}.pdf` (directly in raw-input folder)
- Returns metadata: local path, page range, page count, S3 URL (if uploaded)
- Memory-efficient: processes one split at a time
- Error handling: validates inputs, handles file system and PDF errors
- S3 uploads are best-effort (logs warnings but doesn't fail)

**Use Cases**:

- Pre-processing large PDFs before OCR
- Splitting manuals into sections for parallel processing
- Creating chapter-based splits for better organization
- **NEW**: Extracting specific sections from large documents (e.g., only chapter 5, pages 100-200)

### Docker Images

- **runner** target: Lean production image using Next.js standalone output (~300MB)
- **ops** target: Full image with node_modules, src, scripts, datasets for migrations and embedding jobs (~1.5GB)
