import { createHash } from "node:crypto";
import { chunkdown } from "chunkdown";
import { env } from "src/env";

import { CHUNKING } from "@/lib/constants";
import {
  fetchFromS3,
  listObjectsFromS3,
} from "../../../scripts/utils/s3-client";

type Breadcrumb = {
  text: string;
  depth: number;
};

type Chunk = {
  id: string;
  content: string;
  breadcrumbs?: Breadcrumb[];
  pageNumber?: number;
  hasVisual: boolean;
  documentId: string;
};

// Regex to split document by page markers and capture page numbers
const PAGE_SPLIT_PATTERN = /<page_count>(\d+)<\/page_count>/g;

// Regex to detect <figure> tags (indicates visual content)
const FIGURE_TAG_PATTERN = /<figure[\s>]/i;

type PageContent = {
  pageNumber: number;
  content: string;
};

const REMOVE_STRINGS = [
  "UNCONTROLLED IF DOWNLOADED OR PRINTED",
  "Intentionally left blank",
  "Continued on the following page",
  "Continued from the previous page",
];

const REMOVE_PATTERNS = [
  /HS-T\w+/gi,
  /Applicable\s*to:\s*HS-T[A-Z0-9,\s]+/gi,
  /thai\s*airways/gi,
  /\bTHAI\b/g,
  /\bTHA\w*/g,
];

function cleanText(text: string): string {
  let cleaned = text;

  for (const str of REMOVE_STRINGS) {
    cleaned = cleaned.replaceAll(str, "");
  }

  for (const pattern of REMOVE_PATTERNS) {
    cleaned = cleaned.replaceAll(pattern, "");
  }

  return cleaned;
}

type DocumentContent = {
  documentId: string;
  content: string;
};

/**
 * Load all markdown documents from the S3 bucket's "markdown" folder.
 * Each file's key (without extension) is used as the documentId.
 */
export async function loadDocuments(): Promise<DocumentContent[]> {
  console.log("📂 Fetching markdown files from S3...");

  // List all objects in the "markdown/" prefix
  const s3Objects = await listObjectsFromS3({ prefix: env.S3_MARKDOWN_PREFIX });

  // Filter for .md files only
  const markdownFiles = s3Objects.filter((obj) => obj.key.endsWith(".md"));

  console.log(`📄 Found ${markdownFiles.length} markdown files in S3`);

  if (markdownFiles.length === 0) {
    console.warn(
      "⚠️  No markdown files found in S3 bucket under 'markdown/' prefix"
    );
    return [];
  }

  // Fetch all markdown files in parallel
  const documents = await Promise.all(
    markdownFiles.map(async (file) => {
      const rawContent = await fetchFromS3({ key: file.key });

      if (!rawContent || typeof rawContent !== "string") {
        console.error(`✗ Failed to fetch or invalid content for ${file.key}`);
        return null;
      }

      // Extract documentId from the file key (use only the filename without path or extension)
      const documentId =
        file.key
          .replace(/^markdown\//, "")
          .replace(/\.md$/, "")
          .split("/")
          .pop() ?? file.key;

      console.log(`✓ Loaded ${file.key} (${documentId})`);

      return {
        documentId,
        content: cleanText(rawContent),
      };
    })
  );

  // Filter out null results (failed fetches)
  const validDocuments = documents.filter(
    (doc): doc is DocumentContent => doc !== null
  );

  console.log(
    `✓ Successfully loaded ${validDocuments.length} documents from S3`
  );

  return validDocuments;
}

/**
 * Split document content into pages based on <page_count>n</page_count> markers.
 * Each page includes content UP TO (and including) its page marker.
 * The page number marker appears at the bottom of each page.
 */
function splitIntoPages(content: string): PageContent[] {
  const pages: PageContent[] = [];
  let lastIndex = 0;

  // Find all page markers and their positions
  const matches = [...content.matchAll(PAGE_SPLIT_PATTERN)];

  for (const match of matches) {
    if (match.index === undefined) continue;

    const pageNumber = parseInt(match[1] ?? "0", 10);
    // Include everything from last position up to and including this marker
    const endIndex = match.index + match[0].length;
    const pageContent = content.substring(lastIndex, endIndex);

    pages.push({
      pageNumber,
      content: pageContent,
    });

    lastIndex = endIndex;
  }

  // Handle any remaining content after the last page marker (shouldn't happen normally)
  if (lastIndex < content.length) {
    const remainingContent = content.substring(lastIndex);
    if (remainingContent.trim().length > 0) {
      pages.push({
        pageNumber:
          pages.length > 0 ? (pages[pages.length - 1]?.pageNumber ?? 0) + 1 : 1,
        content: remainingContent,
      });
    }
  }

  return pages;
}

/**
 * Check if chunk content contains a <figure> tag indicating visual content.
 */
function hasVisualContent(content: string): boolean {
  return FIGURE_TAG_PATTERN.test(content);
}

/**
 * Process documents one at a time to reduce memory usage.
 * Creates chunks incrementally instead of loading all documents into memory at once.
 */
export async function createChunksIncremental(): Promise<Chunk[]> {
  const documents = await loadDocuments();

  const allChunks: Chunk[] = [];

  for (const [docIndex, doc] of documents.entries()) {
    console.log(
      `\nProcessing document ${docIndex + 1}/${documents.length}: ${doc.documentId}`
    );
    console.log(
      `  Document size: ${(doc.content.length / 1024).toFixed(2)} KB`
    );

    // Create a new splitter instance for each document to avoid memory accumulation
    const splitter = chunkdown({
      chunkSize: CHUNKING.CHUNK_SIZE,
      maxOverflowRatio: CHUNKING.MAX_OVERFLOW_RATIO,
      rules: {
        link: { split: "never-split", style: "inline" },
        image: { split: "never-split", style: "inline" },
        table: { split: "allow-split" },
        list: { split: { rule: "size-split", size: 500 } },
        blockquote: { split: { rule: "size-split", size: 800 } },
        formatting: { split: "never-split" },
      },
    });

    // Split document into pages first
    const pages = splitIntoPages(doc.content);
    console.log(`  Pages: ${pages.length}`);

    let docChunkCount = 0;

    // Chunk each page separately, preserving page number
    for (const [pageIndex, page] of pages.entries()) {
      const { chunks } = splitter.split(page.content);

      const pageChunks = chunks
        .filter(
          (chunk) => chunk.text.trim().length >= CHUNKING.MIN_CHUNK_LENGTH
        )
        .map((chunk) => ({
          id: hashChunk(chunk.text),
          content: chunk.text,
          breadcrumbs: chunk.breadcrumbs,
          pageNumber: page.pageNumber,
          hasVisual: hasVisualContent(chunk.text),
          documentId: doc.documentId,
        }));

      allChunks.push(...pageChunks);
      docChunkCount += pageChunks.length;

      // Log progress every 50 pages
      if ((pageIndex + 1) % 50 === 0) {
        console.log(
          `    Progress: ${pageIndex + 1}/${pages.length} pages (${docChunkCount} chunks)`
        );
      }
    }

    console.log(
      `  ✓ Completed: ${docChunkCount} chunks (${allChunks.length} total)`
    );
  }

  console.log(`\nAll documents processed: ${allChunks.length} total chunks`);
  return allChunks;
}

/**
 * Original implementation - loads all documents and processes them together.
 * @deprecated Use createChunksIncremental() for better memory efficiency
 */
export async function createChunks(): Promise<Chunk[]> {
  const documents = await loadDocuments();

  const splitter = chunkdown({
    chunkSize: CHUNKING.CHUNK_SIZE,
    maxOverflowRatio: CHUNKING.MAX_OVERFLOW_RATIO,
    rules: {
      link: { split: "never-split", style: "inline" },
      image: { split: "never-split", style: "inline" },
      table: { split: "allow-split" },
      list: { split: { rule: "size-split", size: 500 } },
      blockquote: { split: { rule: "size-split", size: 800 } },
      formatting: { split: "never-split" },
    },
  });

  const allChunks: Chunk[] = [];

  for (const doc of documents) {
    // Split document into pages first
    const pages = splitIntoPages(doc.content);

    // Chunk each page separately, preserving page number
    for (const page of pages) {
      const { chunks } = splitter.split(page.content);

      const pageChunks = chunks
        .filter(
          (chunk) => chunk.text.trim().length >= CHUNKING.MIN_CHUNK_LENGTH
        )
        .map((chunk) => ({
          id: hashChunk(chunk.text),
          content: chunk.text,
          breadcrumbs: chunk.breadcrumbs,
          pageNumber: page.pageNumber,
          hasVisual: hasVisualContent(chunk.text),
          documentId: doc.documentId,
        }));

      allChunks.push(...pageChunks);
    }
  }

  return allChunks;
}

export function hashChunk(content: string): string {
  return createHash("sha256").update(content).digest("hex");
}
