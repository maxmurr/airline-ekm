# Airline RAG

A Retrieval-Augmented Generation (RAG) application for airline technical documentation, specifically designed for Airbus A350 FCTM/FCOM manuals. Features hybrid search combining BM25 keyword search and vector semantic search with LLM reranking.

For detailed architecture, commands, and technical documentation, see [CLAUDE.md](./CLAUDE.md).

## Prerequisites

- [Bun](https://bun.sh/) (v1.0+)
- [Docker](https://www.docker.com/) and Docker Compose
- [Git LFS](https://git-lfs.com/)
- [OpenRouter API Key](https://openrouter.ai/)

## Quick Start

### 1. Clone and Install

```bash
git lfs install
git clone <repository-url>
cd airline-rag
bun install
```

### 2. Environment Setup

```bash
cp .env.example .env
```

Edit `.env` with your settings:

```env
# Required
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/airline_rag"
OPENROUTER_API_KEY="your-openrouter-api-key"
RUNPOD_RERANKER_URL="https://your-runpod-endpoint.proxy.runpod.net"
REVALIDATE_SECRET="your-secure-random-string"

# Optional
BASE_URL="http://localhost:3000"
LOG_LEVEL="info"
```

### 3. Start Database

```bash
docker compose up -d
```

### 4. Run Migrations

```bash
bun run db:migrate
```

### 5. Generate Embeddings

```bash
bun run db:embed
```

### 6. Start Development Server

```bash
bun run dev
```

The application will be available at [http://localhost:3000](http://localhost:3000).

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

## Available Routes

| Route          | Description                                 |
| -------------- | ------------------------------------------- |
| `/chat`        | RAG chat interface                          |
| `/data/chunk`  | Browse and search chunks without reranking  |
| `/data/rerank` | Browse and search chunks with LLM reranking |
| `/api/docs`    | OpenAPI documentation (Scalar UI)           |

## Common Tasks

```bash
# Check code quality before committing
bun run check

# Reset database and re-embed (useful for schema changes)
bun run db:reset && bun run db:migrate && bun run db:embed

# Run evaluation tests
bun run eval:dev     # Watch mode
bun run eval:ci      # CI mode with 70% threshold

# Analyze bundle size
bun run analyze
```

## Project Structure

```
src/
├── app/                    # Next.js App Router pages
│   ├── chat/              # Chat interface
│   ├── data/              # Data viewers (chunk, rerank)
│   └── api/               # API route handlers
├── components/            # React components
├── lib/                   # Shared utilities and services
└── server/
    ├── ai/                # AI providers and agents
    │   ├── agents/        # Chat agents (airline.ts, airline-minimal.ts, reranker.ts)
    │   └── tools/         # Agent tools (search.ts)
    ├── api/               # Elysia API endpoints
    ├── db/                # Database schema and migrations
    └── search/            # Hybrid search (BM25, vector, RRF fusion)
```
