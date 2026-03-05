# Image-Aware RAG Implementation

This document summarizes the implementation of visual/image support in the RAG pipeline, enabling the AI agent to answer questions using both text chunks and page images when the content contains diagrams or figures.

## Overview

The implementation extends the existing RAG pipeline to:

1. Detect visual elements (`<figure>` tags) in document chunks during embedding
2. Track page numbers for each chunk
3. Fetch corresponding page images from S3 when a chunk has visual content
4. Pass images to the vision-capable LLM (Qwen3-VL) for enhanced answers

## Architecture

```
┌─────────────────────────────────────────────────────────────────────────┐
│                           EMBEDDING PHASE                                │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│   Document (Markdown)                                                    │
│         │                                                                │
│         ▼                                                                │
│   Split by <page_number>n</page_number> markers                          │
│         │                                                                │
│         ▼                                                                │
│   Chunk each page separately                                             │
│         │                                                                │
│         ▼                                                                │
│   For each chunk:                                                        │
│   - Detect <figure> tags → hasVisual flag                                │
│   - Inherit page number from page                                        │
│   - Track document source → documentId                                   │
│         │                                                                │
│         ▼                                                                │
│   Store in DB: content + embedding + pageNumber + hasVisual + documentId │
│                                                                          │
└─────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────┐
│                           RETRIEVAL PHASE                                │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│   User Query                                                             │
│         │                                                                │
│         ▼                                                                │
│   Hybrid Search (BM25 + Embeddings + RRF + Reranking)                    │
│         │                                                                │
│         ▼                                                                │
│   For each result chunk:                                                 │
│   - If hasVisual=true AND pageNumber exists:                             │
│     - Generate presigned URL for s3://{bucket}/{documentId}/page_{n}.png │
│     - URL expires in 2 minutes (configurable)                            │
│         │                                                                │
│         ▼                                                                │
│   Return chunks with text content + presigned image URLs                 │
│                                                                          │
└─────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────┐
│                           GENERATION PHASE                               │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│   Tool Result (multimodal)                                               │
│   - Text: JSON with chunk content                                        │
│   - Images: Presigned URLs (file-url type) for visual chunks             │
│         │                                                                │
│         ▼                                                                │
│   Vision LLM (Qwen3-VL)                                                  │
│   - Reads text content                                                   │
│   - Fetches images via presigned URLs                                    │
│   - Synthesizes answer from both                                         │
│         │                                                                │
│         ▼                                                                │
│   Response with visual context                                           │
│                                                                          │
└─────────────────────────────────────────────────────────────────────────┘
```

## Files Modified

### Database Schema

**`src/server/db/schema.ts`**

- Added `pageNumber` (integer) - the page number where the chunk appears
- Added `hasVisual` (boolean) - flag indicating if chunk contains `<figure>` tag
- Added `documentId` (varchar) - identifier for the source document

### Chunk Processing

**`src/server/search/chunks.ts`**

- Rewrote document processing to split by pages first, then chunk each page
- `splitIntoPages()` - splits document content by `<page_number>n</page_number>` markers
- `hasVisualContent()` - detects `<figure>` tags in chunk content
- Each chunk now inherits its page's number, ensuring accurate page attribution

### Data Access Layer

**`src/server/data-access/embeddings.ts`**

- Updated `InsertEmbeddingData` type to include new fields
- Updated `VectorSearchResult` type to return new fields
- Modified insert and query functions

**`src/server/data-access/chunks.ts`**

- Updated `BM25SearchResult` type
- Modified raw SQL query to select new columns

### Search Pipeline

**`src/server/search/embeddings.ts`**

- Updated `Chunk` type to include metadata
- Pass metadata through embedding pipeline to database

**`src/server/search/hybrid.ts`**

- Include `pageNumber`, `hasVisual`, `documentId` in search results

**`src/lib/types.ts`**

- Updated `ChunkWithScores` type with optional visual metadata fields

### S3 Storage

**`src/server/storage/s3.ts`** (NEW)

- `getPageImageAsPresignedUrl()` - generates a short-lived presigned URL for a page image
- `getPageImageAsBase64()` - fetches a single page image as base64 (legacy, not used)
- `getPageImagesAsBase64()` - fetches multiple images in parallel as base64 (legacy)

**Why Presigned URLs instead of Base64?**

Base64-encoded images caused token overflow errors (407K tokens vs 262K max context). Presigned URLs solve this by:

| Aspect      | Base64           | Presigned URL       |
| ----------- | ---------------- | ------------------- |
| Token usage | ~100K+ per image | ~200-300 chars      |
| Privacy     | Embedded in API  | 2-minute expiry     |
| Latency     | Download+encode  | Just URL generation |

The default expiration is 2 minutes (`PRESIGNED_URL_EXPIRATION_SECONDS = 120`), giving the model enough time to fetch images while minimizing exposure.

### Search Tool

**`src/server/ai/tools/search.ts`**

- Generates presigned URLs for chunks with `hasVisual=true`
- Uses `toModelOutput` to return multimodal content (text + images)
- Returns text (JSON) and `file-url` image parts to the LLM using `ToolResultOutput` type

### Agent

**`src/server/ai/agents/airline.ts`**

- Updated system prompt with `<visual-content>` section
- Instructs the LLM to examine images and reference visual elements

### Environment

**`src/env.ts`**

- Added S3 configuration variables (optional)

**`.env.example`**

- Added S3 configuration template

## Document Format Requirements

### Page Number Markers

Pages must end with a marker in this format:

```
Content of the page...
<page_number>42</page_number>
```

### Figure Tags

Visual content must be wrapped in `<figure>` tags:

```html
<figure>Description of the diagram or image...</figure>
```

### S3 Image Structure

Page images must be stored in S3 with this pattern:

```
s3://{bucket}/{documentId}/page_{pageNumber}.jpg

Example:
s3://my-bucket/A350_FCOM/page_42.jpg
```

## Configuration

Add to `.env`:

```env
# S3 Configuration (optional - for page images in visual RAG)
AWS_ACCESS_KEY_ID="your-access-key"
AWS_SECRET_ACCESS_KEY="your-secret-key"
AWS_REGION="us-east-1"
S3_BUCKET_NAME="your-bucket-name"
```

## Usage

1. **Prepare documents** with `<page_number>` markers and `<figure>` tags
2. **Upload page images** to S3 with the correct naming pattern
3. **Run embedding**: `bun run embed`
4. **Query the agent** - it will automatically fetch and examine images for visual content
