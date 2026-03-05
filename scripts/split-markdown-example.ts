#!/usr/bin/env bun

/**
 * Example script to split markdown files by page count.
 *
 * Usage:
 *   bun scripts/split-markdown-example.ts <input-file> <batch-size>
 *
 * Examples:
 *   bun scripts/split-markdown-example.ts datasets/A350_FCTM_img.md 1000
 *   bun scripts/split-markdown-example.ts datasets/tesla-manual.md 500
 *
 * Output:
 *   Files will be saved to tmp/<filename>-splits/ directory
 */
import { splitMarkdownByPageCount } from "./utils/markdown-helper";

async function main() {
  const args = process.argv.slice(2);

  if (args.length < 2) {
    console.error(
      "Usage: bun scripts/split-markdown-example.ts <input-file> <batch-size>"
    );
    console.error("\nExamples:");
    console.error(
      "  bun scripts/split-markdown-example.ts datasets/A350_FCTM_img.md 1000"
    );
    console.error(
      "  bun scripts/split-markdown-example.ts datasets/tesla-manual.md 500"
    );
    process.exit(1);
  }

  const inputPath = args[0];
  const batchSizeStr = args[1];

  if (!inputPath || !batchSizeStr) {
    console.error("Error: Missing required arguments");
    process.exit(1);
  }

  const batchSize = parseInt(batchSizeStr, 10);

  if (isNaN(batchSize) || batchSize <= 0) {
    console.error(
      `Error: Invalid batch size "${batchSizeStr}". Must be a positive integer.`
    );
    process.exit(1);
  }

  try {
    const results = await splitMarkdownByPageCount({
      inputPath,
      batchSize,
    });

    console.log("\nSplit Results:");
    console.log("─".repeat(80));
    for (const result of results) {
      console.log(
        `Pages ${result.startPage.toString().padStart(4)}-${result.endPage.toString().padEnd(4)} → ${result.filePath}`
      );
    }
    console.log("─".repeat(80));
    console.log(`Total: ${results.length} file(s)`);
  } catch (error) {
    console.error(
      "Error:",
      error instanceof Error ? error.message : String(error)
    );
    process.exit(1);
  }
}

await main();
