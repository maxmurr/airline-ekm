import { splitPdf } from "./utils/pdf-helper";

/**
 * Example script to split a PDF into smaller batches
 *
 * Usage:
 *   bun run scripts/split-pdf-example.ts <input-pdf> <batch-size> [--upload-s3] [--range start-end]
 *
 * Examples:
 *   bun run scripts/split-pdf-example.ts document.pdf 10
 *   bun run scripts/split-pdf-example.ts /path/to/large.pdf 20 --upload-s3
 *   bun run scripts/split-pdf-example.ts document.pdf 10 --range 100-200
 *   bun run scripts/split-pdf-example.ts document.pdf 101 --range 100-200  # Single file with pages 100-200
 */

async function main() {
  const args = process.argv.slice(2);

  if (args.length < 2) {
    console.error(
      "Usage: bun run scripts/split-pdf-example.ts <input-pdf> <batch-size> [--upload-s3] [--range start-end]"
    );
    console.error("\nExamples:");
    console.error("  bun run scripts/split-pdf-example.ts document.pdf 10");
    console.error(
      "  bun run scripts/split-pdf-example.ts /path/to/large.pdf 20 --upload-s3"
    );
    console.error(
      "  bun run scripts/split-pdf-example.ts document.pdf 10 --range 100-200"
    );
    console.error(
      "  bun run scripts/split-pdf-example.ts document.pdf 101 --range 100-200  # Single file"
    );
    process.exit(1);
  }

  const inputPath = args[0]!; // Safe: we checked args.length >= 2
  const batchSize = parseInt(args[1]!, 10); // Safe: we checked args.length >= 2
  const uploadToS3 = args.includes("--upload-s3");

  // Parse page range if provided
  let pageRange: { start: number; end: number } | undefined;
  const rangeIndex = args.indexOf("--range");
  if (rangeIndex !== -1 && rangeIndex + 1 < args.length) {
    const rangeStr = args[rangeIndex + 1]!;
    const rangeRegex = /^(\d+)-(\d+)$/;
    const match = rangeRegex.exec(rangeStr);
    if (!match) {
      console.error(
        `Error: Invalid range format "${rangeStr}". Expected format: start-end (e.g., 100-200)`
      );
      process.exit(1);
    }
    const start = parseInt(match[1]!, 10);
    const end = parseInt(match[2]!, 10);
    if (start < 1 || end < start) {
      console.error(
        `Error: Invalid range "${rangeStr}". Start must be >= 1 and end must be >= start.`
      );
      process.exit(1);
    }
    pageRange = { start, end };
  }

  if (isNaN(batchSize) || batchSize <= 0) {
    console.error(
      `Error: Invalid batch size "${args[1]}". Must be a positive number.`
    );
    process.exit(1);
  }

  console.log("=".repeat(80));
  console.log("PDF Split Utility");
  console.log("=".repeat(80));
  console.log();

  try {
    const results = await splitPdf({
      inputPath,
      batchSize,
      uploadToS3,
      pageRange,
    });

    console.log();
    console.log("=".repeat(80));
    console.log("Split Results");
    console.log("=".repeat(80));
    console.log();
    console.log(`Total splits: ${results.length}`);
    console.log();

    results.forEach((result, index) => {
      console.log(`Split ${index + 1}:`);
      console.log(
        `  Pages: ${result.startPage}-${result.endPage} (${result.pageCount} pages)`
      );
      console.log(`  File: ${result.filePath}`);
      if (result.s3Url) {
        console.log(`  S3 URL: ${result.s3Url}`);
      }
      console.log();
    });

    console.log("✓ PDF split completed successfully!");
  } catch (error) {
    console.error();
    console.error("=".repeat(80));
    console.error("Error");
    console.error("=".repeat(80));
    console.error();
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error(`✗ Failed to split PDF: ${errorMessage}`);
    console.error();
    process.exit(1);
  }
}

await main();
