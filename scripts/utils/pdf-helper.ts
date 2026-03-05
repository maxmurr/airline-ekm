import fs from "fs/promises";
import path from "path";
import dotenv from "dotenv";
import { PDFDocument } from "pdf-lib";

import { uploadToS3 } from "./s3-client";

dotenv.config();

export interface SplitPdfOptions {
  inputPath: string; // Path to source PDF
  batchSize: number; // Pages per split (e.g., 10)
  outputDir?: string; // Default: "tmp" in project root
  uploadToS3?: boolean; // Upload split files to S3 (default: false)
  pageRange?: { start: number; end: number }; // Optional: Extract specific page range only (1-indexed, inclusive)
}

export interface SplitResult {
  filePath: string; // Local path to split PDF
  startPage: number; // Starting page (1-indexed)
  endPage: number; // Ending page (inclusive)
  pageCount: number; // Number of pages in this split
  s3Url?: string; // S3 URL if uploadToS3 is true
}

/**
 * Split a PDF into multiple smaller PDFs based on batch size.
 * Optionally extract only a specific page range.
 * @param options SplitPdfOptions
 * @returns Array of SplitResult with metadata for each split PDF
 * @example
 * // Split entire PDF into 10-page batches
 * await splitPdf({ inputPath: "doc.pdf", batchSize: 10 })
 *
 * // Extract only pages 100-200, then split into 10-page batches
 * await splitPdf({ inputPath: "doc.pdf", batchSize: 10, pageRange: { start: 100, end: 200 } })
 *
 * // Extract exactly pages 100-200 as a single file
 * await splitPdf({ inputPath: "doc.pdf", batchSize: 101, pageRange: { start: 100, end: 200 } })
 */
export async function splitPdf(
  options: SplitPdfOptions
): Promise<SplitResult[]> {
  const {
    inputPath,
    batchSize,
    outputDir = "tmp",
    uploadToS3: shouldUploadToS3 = false,
    pageRange,
  } = options;

  // Validate inputs
  if (!inputPath) {
    throw new Error("Input path is required");
  }

  if (batchSize <= 0) {
    throw new Error("Batch size must be greater than 0");
  }

  if (pageRange) {
    if (pageRange.start < 1) {
      throw new Error("Page range start must be >= 1");
    }
    if (pageRange.end < pageRange.start) {
      throw new Error("Page range end must be >= start");
    }
  }

  try {
    // Check if input file exists
    await fs.access(inputPath);
  } catch (error) {
    throw new Error(
      `Input file not found: ${inputPath}. ${error instanceof Error ? error.message : String(error)}`
    );
  }

  // Extract filename without extension for prefix
  const filename = path.basename(inputPath, path.extname(inputPath));

  console.log(`Splitting PDF: ${inputPath}`);
  console.log(`  Filename: ${filename}`);
  console.log(`  Batch size: ${batchSize}`);

  // Load the PDF
  let pdfDoc: PDFDocument;
  try {
    const pdfBytes = await fs.readFile(inputPath);
    pdfDoc = await PDFDocument.load(pdfBytes);
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    throw new Error(`Failed to load PDF: ${errorMessage}`);
  }

  const totalPages = pdfDoc.getPageCount();
  console.log(`  Total pages: ${totalPages}`);

  // Validate page range against total pages
  if (pageRange) {
    if (pageRange.end > totalPages) {
      throw new Error(
        `Page range end (${pageRange.end}) exceeds total pages (${totalPages})`
      );
    }
    console.log(`  Extracting range: ${pageRange.start}-${pageRange.end}`);
  }

  // Determine the working range (either specified range or entire document)
  const workingStartPage = pageRange?.start ?? 1;
  const workingEndPage = pageRange?.end ?? totalPages;
  const workingTotalPages = workingEndPage - workingStartPage + 1;

  // Resolve output directory to absolute path
  const projectRoot = process.cwd();
  const absoluteOutputDir = path.isAbsolute(outputDir)
    ? outputDir
    : path.join(projectRoot, outputDir);

  console.log(`  Output: ${absoluteOutputDir}/`);

  // Create output directory if it doesn't exist
  try {
    await fs.mkdir(absoluteOutputDir, { recursive: true });
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    throw new Error(`Failed to create output directory: ${errorMessage}`);
  }

  // Calculate number of splits based on working range
  const numSplits = Math.ceil(workingTotalPages / batchSize);
  console.log(`  Creating ${numSplits} split(s)...`);

  const results: SplitResult[] = [];

  // Split PDF into batches within the working range
  for (let i = 0; i < numSplits; i++) {
    const startPage = workingStartPage + i * batchSize; // 1-indexed
    const endPage = Math.min(
      workingStartPage + (i + 1) * batchSize - 1,
      workingEndPage
    ); // inclusive
    const pageCount = endPage - startPage + 1;

    // Create new PDF document for this split
    const splitPdf = await PDFDocument.create();

    // Copy pages from source PDF (0-indexed in pdf-lib)
    const pages = await splitPdf.copyPages(
      pdfDoc,
      Array.from({ length: pageCount }, (_, j) => startPage - 1 + j)
    );

    // Add copied pages to new document
    pages.forEach((page) => splitPdf.addPage(page));

    // Generate filename for this split
    const splitFilename = `${filename}-${startPage}-${endPage}.pdf`;
    const splitPath = path.join(absoluteOutputDir, splitFilename);

    // Save split PDF
    try {
      const splitPdfBytes = await splitPdf.save();
      await fs.writeFile(splitPath, splitPdfBytes);
      console.log(`  ✓ ${splitFilename} (${pageCount} pages)`);
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      throw new Error(
        `Failed to save split PDF ${splitFilename}: ${errorMessage}`
      );
    }

    // Upload to S3 if enabled
    let s3Url: string | undefined;
    if (shouldUploadToS3) {
      try {
        const s3InputPrefix = process.env.S3_INPUT_PREFIX ?? "raw-input";
        const s3Key = `${s3InputPrefix}/${splitFilename}`;

        const splitPdfBytes = await fs.readFile(splitPath);
        const uploadResult = await uploadToS3({
          content: splitPdfBytes,
          key: s3Key,
          contentType: "application/pdf",
        });

        if (uploadResult) {
          s3Url = uploadResult;
          console.log(`    ↑ Uploaded to S3: ${s3Key}`);
        }
      } catch (error) {
        const errorMessage =
          error instanceof Error ? error.message : String(error);
        console.warn(
          `    ✗ Failed to upload ${splitFilename} to S3: ${errorMessage}`
        );
      }
    }

    results.push({
      filePath: splitPath,
      startPage,
      endPage,
      pageCount,
      ...(s3Url && { s3Url }),
    });
  }

  console.log(`✓ Created ${results.length} split PDF(s)`);

  return results;
}
