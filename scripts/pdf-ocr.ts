import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import OpenAI from "openai";

import type { BatchUploadResult } from "./utils/s3-client.js";
import { env } from "../src/env.js";
import { processWithQueue } from "./utils/queue-worker.js";
import {
  batchUploadToS3,
  fetchFromS3,
  listObjectsFromS3,
  shouldUploadToS3,
  uploadToS3,
} from "./utils/s3-client.js";

// Configuration
const OLLAMA_BASE_URL =
  process.env.OLLAMA_BASE_URL ?? "http://localhost:11434/v1";
const MODEL_NAME = process.env.OCR_MODEL ?? "scb10x/typhoon-ocr1.5-3b";
const OUTPUT_DIR = "output";
const DPI = env.OCR_IMAGE_DPI; // Higher DPI for better Thai text rendering

// Parallel rendering configuration
const PARALLEL_THRESHOLD_PAGES = parseInt(
  process.env.PDF_PARALLEL_THRESHOLD ?? "10",
  10
);
const PAGES_PER_WORKER = parseInt(process.env.PDF_PAGES_PER_WORKER ?? "20", 10);

// OCR prompt from Typhoon model card
// REMARK: ALL typhoon-ocr model only works with this specific prompt, cannot adjust.
const OCR_PROMPT = `Extract all text from the image.

Instructions:
- Only return the clean Markdown.
- Do not include any explanation or extra text.
- You must include all information on the page.

Formatting Rules:
- Tables: Render tables using <table>...</table> in clean HTML format.
- Equations: Render equations using LaTeX syntax with inline ($...$) and block ($$...$$).
- Images/Charts/Diagrams: Wrap any clearly defined visual areas (e.g. charts, diagrams, pictures) in:

<figure>
Describe the image's main elements (people, objects, text), note any contextual clues (place, event, culture), mention visible text and its meaning, provide deeper analysis when relevant (especially for financial charts, graphs, or documents), comment on style or architecture if relevant, then give a concise overall summary. Describe in Thai.
</figure>

- Page Numbers: Wrap page numbers in <page_number>...</page_number> (e.g., <page_number>14</page_number>).
- Checkboxes: Use ☐ for unchecked and ☑ for checked boxes`;

interface OcrResult {
  pageNumber: number;
  content: string;
}

function parseArgs(): {
  saveImages: boolean;
  saveOutputLocal: boolean;
  noParallel: boolean;
} {
  const args = process.argv.slice(2);
  const saveImages = args.includes("--save-images");
  const saveOutputLocal = args.includes("--save-output-local");
  const noParallel = args.includes("--no-parallel");

  return { saveImages, saveOutputLocal, noParallel };
}

async function getPdfsFromS3(): Promise<string[]> {
  const inputPrefix = env.S3_INPUT_PREFIX;
  console.log(`Fetching PDFs from S3 ${inputPrefix} folder...`);
  const objects = await listObjectsFromS3({ prefix: `${inputPrefix}/` });

  const pdfKeys = objects
    .filter((obj) => obj.key.toLowerCase().endsWith(".pdf"))
    .map((obj) => obj.key);

  if (pdfKeys.length === 0) {
    console.error(`No PDF files found in S3 ${inputPrefix} folder`);
    process.exit(1);
  }

  console.log(`Found ${pdfKeys.length} PDF(s) in S3:`);
  pdfKeys.forEach((key) => console.log(`  - ${key}`));

  return pdfKeys;
}

async function downloadPdfFromS3(
  s3Key: string,
  outputPath: string
): Promise<void> {
  console.log(`Downloading ${s3Key}...`);
  const buffer = await fetchFromS3({ key: s3Key, asBuffer: true });

  if (!buffer || !(buffer instanceof Buffer)) {
    throw new Error(`Failed to download PDF from S3: ${s3Key}`);
  }

  fs.writeFileSync(outputPath, buffer);
  console.log(`✓ Downloaded to ${outputPath}`);
}

function getPdfPageCount(pdfPath: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const proc = spawn("pdfinfo", [pdfPath]);
    let stdout = "";
    let stderr = "";

    proc.stdout.on("data", (data: Buffer) => {
      stdout += data.toString();
    });

    proc.stderr.on("data", (data: Buffer) => {
      stderr += data.toString();
    });

    proc.on("close", (code) => {
      if (code !== 0) {
        reject(new Error(`pdfinfo failed with code ${code}: ${stderr}`));
        return;
      }

      const match = /^Pages:\s+(\d+)/m.exec(stdout);
      if (!match?.[1]) {
        reject(new Error("Could not determine page count from pdfinfo output"));
        return;
      }

      const pageCount = parseInt(match[1], 10);
      resolve(pageCount);
    });

    proc.on("error", (err) => {
      reject(
        new Error(
          `Failed to run pdfinfo: ${err.message}. Make sure poppler-utils is installed (apt-get install poppler-utils)`
        )
      );
    });
  });
}

function runPdftocairo(
  pdfPath: string,
  outputDir: string,
  baseName: string,
  firstPage?: number,
  lastPage?: number
): Promise<void> {
  return new Promise((resolve, reject) => {
    const args = ["-png", "-r", String(DPI)];

    // Add page range flags if specified
    if (firstPage !== undefined && lastPage !== undefined) {
      args.push("-f", String(firstPage), "-l", String(lastPage));
    }

    args.push(pdfPath, path.join(outputDir, baseName));

    const proc = spawn("pdftocairo", args);
    let stderr = "";

    proc.stderr.on("data", (data: Buffer) => {
      stderr += data.toString();
    });

    proc.on("close", (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`pdftocairo failed with code ${code}: ${stderr}`));
      }
    });

    proc.on("error", (err) => {
      reject(
        new Error(
          `Failed to run pdftocairo: ${err.message}. Make sure poppler is installed (brew install poppler)`
        )
      );
    });
  });
}

async function renderPdfToImagesSequential(
  pdfPath: string,
  outputDir: string
): Promise<string[]> {
  const baseName = path.basename(pdfPath, path.extname(pdfPath));

  await runPdftocairo(pdfPath, outputDir, baseName);

  // Find generated images
  const files = fs.readdirSync(outputDir);
  const imageFiles = files
    .filter((f) => f.startsWith(baseName) && f.endsWith(".png"))
    .sort((a, b) => {
      // Extract page numbers from filenames (e.g., "file-1.png", "file-2.png")
      const matchA = /-(\d+)\.png$/.exec(a);
      const matchB = /-(\d+)\.png$/.exec(b);
      const numA = parseInt(matchA?.[1] ?? "0", 10);
      const numB = parseInt(matchB?.[1] ?? "0", 10);
      return numA - numB;
    })
    .map((f) => path.join(outputDir, f));

  return imageFiles;
}

async function renderPdfToImagesParallel(
  pdfPath: string,
  outputDir: string,
  totalPages: number
): Promise<string[]> {
  const baseName = path.basename(pdfPath, path.extname(pdfPath));

  // Calculate optimal concurrency
  const cpuCount = os.cpus().length;
  const concurrency = Math.min(
    cpuCount,
    Math.ceil(totalPages / PAGES_PER_WORKER)
  );

  // Split pages into ranges
  const pagesPerWorker = Math.ceil(totalPages / concurrency);
  const pageRanges: Array<{ startPage: number; endPage: number }> = [];

  for (let i = 0; i < concurrency; i++) {
    const startPage = i * pagesPerWorker + 1;
    const endPage = Math.min((i + 1) * pagesPerWorker, totalPages);
    if (startPage <= totalPages) {
      pageRanges.push({ startPage, endPage });
    }
  }

  console.log(
    `  Using ${pageRanges.length} parallel workers (${pagesPerWorker} pages per worker)`
  );

  // Process page ranges in parallel using BullMQ
  await processWithQueue(
    "pdf-render-pages",
    pageRanges.map((range, index) => ({
      startPage: range.startPage,
      endPage: range.endPage,
      workerIndex: index,
    })),
    async (data) => {
      await runPdftocairo(
        pdfPath,
        outputDir,
        baseName,
        data.startPage,
        data.endPage
      );
      return { success: true, range: `${data.startPage}-${data.endPage}` };
    },
    {
      concurrency: pageRanges.length,
      progressInterval: 1,
      metadata: {
        inputDir: pdfPath,
        totalPages: totalPages.toString(),
      },
    }
  );

  // Collect and sort output files
  const files = fs.readdirSync(outputDir);
  const imageFiles = files
    .filter((f) => f.startsWith(baseName) && f.endsWith(".png"))
    .sort((a, b) => {
      const matchA = /-(\d+)\.png$/.exec(a);
      const matchB = /-(\d+)\.png$/.exec(b);
      const numA = parseInt(matchA?.[1] ?? "0", 10);
      const numB = parseInt(matchB?.[1] ?? "0", 10);
      return numA - numB;
    })
    .map((f) => path.join(outputDir, f));

  // Validate all pages rendered
  if (imageFiles.length !== totalPages) {
    throw new Error(
      `Expected ${totalPages} images but found ${imageFiles.length}. Some pages may have failed to render.`
    );
  }

  return imageFiles;
}

async function renderPdfToImages(
  pdfPath: string,
  outputDir: string,
  useParallel = true
): Promise<string[]> {
  // Try to get page count for parallel decision
  let pageCount: number | null = null;
  try {
    pageCount = await getPdfPageCount(pdfPath);
    console.log(`  PDF has ${pageCount} pages`);
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.warn(`  Could not detect page count: ${errorMessage}`);
    console.warn(`  Falling back to sequential rendering`);
  }

  // Use parallel if: enabled, page count detected, and >= threshold
  if (useParallel && pageCount && pageCount >= PARALLEL_THRESHOLD_PAGES) {
    console.log(`  Using parallel rendering (${os.cpus().length} CPU cores)`);
    return renderPdfToImagesParallel(pdfPath, outputDir, pageCount);
  } else {
    console.log(`  Using sequential rendering`);
    return renderPdfToImagesSequential(pdfPath, outputDir);
  }
}

async function ocrPage(
  client: OpenAI,
  imagePath: string,
  pageNumber: number
): Promise<OcrResult> {
  const imageBuffer = fs.readFileSync(imagePath);
  const base64Image = imageBuffer.toString("base64");
  const dataUri = `data:image/png;base64,${base64Image}`;

  try {
    const response = await client.chat.completions.create({
      model: MODEL_NAME,
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: OCR_PROMPT },
            { type: "image_url", image_url: { url: dataUri } },
          ],
        },
      ],
      max_tokens: 10000,
      temperature: 0.1,
      top_p: 0.6,
    });

    const content = response.choices[0]?.message?.content ?? "";
    const pagedContent = content + `\n<page_count>${pageNumber}</page_count>`;
    return { pageNumber, content: pagedContent };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error(`Error OCR page ${pageNumber}: ${errorMessage}`);
    return {
      pageNumber,
      content: `[OCR Error on page ${pageNumber}]\n<page_count>${pageNumber}</page_count>`,
    };
  }
}

function ensureOutputDir(): void {
  if (!fs.existsSync(OUTPUT_DIR)) {
    fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  }
}

function getOutputPath(pdfPath: string): string {
  const baseName = path.basename(pdfPath, path.extname(pdfPath));
  return path.join(OUTPUT_DIR, `${baseName}.md`);
}

async function processPdf(
  pdfPath: string,
  client: OpenAI,
  saveImages: boolean,
  saveOutputLocal: boolean,
  noParallel: boolean
): Promise<void> {
  console.log(`\n${"=".repeat(80)}`);
  console.log(`Processing: ${pdfPath}`);
  console.log("=".repeat(80));

  // Create temp directory for images
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "pdf-ocr-"));
  console.log(`Temp directory: ${tempDir}`);

  try {
    // Render PDF to images using poppler (handles Thai fonts properly)
    console.log("Rendering PDF pages to images...");
    const renderStart = Date.now();
    const imageFiles = await renderPdfToImages(pdfPath, tempDir, !noParallel);
    const renderTime = ((Date.now() - renderStart) / 1000).toFixed(2);
    console.log(`Total pages: ${imageFiles.length}`);
    console.log(`Rendering completed in ${renderTime}s`);

    const results: OcrResult[] = [];
    const baseName = path.basename(pdfPath, path.extname(pdfPath));

    // Batch upload images to S3 if enabled
    if (shouldUploadToS3() && saveImages) {
      console.log("Uploading page images to S3...");

      // Process images in batches to avoid loading all into memory at once
      const BATCH_SIZE = 20; // ~10-40MB per batch instead of 500MB-2GB all at once
      const uploadResults: BatchUploadResult[] = [];

      for (let i = 0; i < imageFiles.length; i += BATCH_SIZE) {
        const batch = imageFiles.slice(i, i + BATCH_SIZE);
        const batchNum = Math.floor(i / BATCH_SIZE) + 1;
        const totalBatches = Math.ceil(imageFiles.length / BATCH_SIZE);

        console.log(
          `  Uploading batch ${batchNum}/${totalBatches} (${batch.length} images)...`
        );

        const uploadItems = batch.map((imagePath, batchIndex) => {
          const pageNum = i + batchIndex + 1;
          const ext = path.extname(imagePath); // .png, .jpg, etc.
          const content = fs.readFileSync(imagePath);
          const s3Key = `datasets/${baseName}/page_${pageNum}${ext}`;
          return {
            content,
            key: s3Key,
            contentType:
              ext === ".png"
                ? "image/png"
                : ext === ".jpg" || ext === ".jpeg"
                  ? "image/jpeg"
                  : "image/png",
          };
        });

        const batchResults = await batchUploadToS3(uploadItems, 5); // Lower concurrency for memory constraints
        uploadResults.push(...batchResults);

        // Force garbage collection between batches if available
        if (global.gc) global.gc();
      }

      const successCount = uploadResults.filter((r) => r.success).length;
      console.log(
        `✓ Uploaded ${successCount}/${imageFiles.length} images to S3`
      );

      if (successCount > 0) {
        console.log(`  📂 S3 path: datasets/${baseName}/`);
      }
    }

    // Process pages concurrently using BullMQ worker
    const ocrConcurrency = Math.min(4, os.cpus().length); // Cap at 4 workers max, match CPU cores
    console.log(
      `Starting concurrent OCR processing with BullMQ (${ocrConcurrency} workers)...`
    );
    const outputPrefix = env.S3_OUTPUT_PREFIX;
    const s3OutputKey = `${outputPrefix}/${baseName}.md`;
    const ocrResults = await processWithQueue(
      "pdf-ocr-pages",
      imageFiles.map((imagePath, index) => ({
        imagePath,
        pageNumber: index + 1,
        totalPages: imageFiles.length,
      })),
      async (data) => {
        return await ocrPage(client, data.imagePath, data.pageNumber);
      },
      {
        concurrency: ocrConcurrency,
        progressInterval: 100,
        metadata: {
          inputDir: pdfPath,
          outputDir: s3OutputKey,
        },
      }
    );
    results.push(...ocrResults);

    // Combine all pages with separators
    const markdown = results
      .sort((a, b) => a.pageNumber - b.pageNumber)
      .map((r) => r.content)
      .join("\n\n---\n\n");

    // Save to output directory
    if (saveOutputLocal) {
      ensureOutputDir();
      const outputPath = getOutputPath(pdfPath);
      fs.writeFileSync(outputPath, markdown, "utf-8");
      console.log(`\nDone! Output saved to: ${outputPath}`);
    }

    // Upload to S3
    if (shouldUploadToS3()) {
      const url = await uploadToS3({
        content: markdown,
        key: s3OutputKey,
        contentType: "text/markdown",
      });
      if (url) {
        console.log(`📎 S3 URL: ${url}`);
      }
    }

    console.log(`✓ Completed processing: ${baseName}`);
  } finally {
    // Clean up temp directory
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

async function main(): Promise<void> {
  const startTime = new Date();
  const { saveImages, saveOutputLocal, noParallel } = parseArgs();

  console.log(`Ollama URL: ${process.env.RUNPOD_BASE_URL ?? OLLAMA_BASE_URL}`);
  console.log(`Model: ${MODEL_NAME}`);

  const client = new OpenAI({
    apiKey: process.env.RUNPOD_API_KEY ?? "ollama", // Ollama doesn't require a real key
    baseURL: process.env.RUNPOD_BASE_URL ?? OLLAMA_BASE_URL,
  });

  // Get all PDFs from S3 raw-input folder
  const pdfKeys = await getPdfsFromS3();

  // Create temp directory for downloaded PDFs
  const tempDownloadDir = fs.mkdtempSync(
    path.join(os.tmpdir(), "pdf-download-")
  );
  console.log(`Download directory: ${tempDownloadDir}`);

  try {
    // Process each PDF
    for (let i = 0; i < pdfKeys.length; i++) {
      const s3Key = pdfKeys[i];
      if (!s3Key) continue;

      const fileName = path.basename(s3Key);
      const localPdfPath = path.join(tempDownloadDir, fileName);

      console.log(`\n[${i + 1}/${pdfKeys.length}] Processing ${s3Key}`);

      // Download PDF from S3
      await downloadPdfFromS3(s3Key, localPdfPath);

      // Process the PDF
      await processPdf(
        localPdfPath,
        client,
        saveImages,
        saveOutputLocal,
        noParallel
      );

      // Clean up the downloaded PDF
      fs.unlinkSync(localPdfPath);
    }

    console.log(`\n${"=".repeat(80)}`);
    console.log(`✓ All PDFs processed successfully!`);
    console.log(`  Total PDFs: ${pdfKeys.length}`);
  } finally {
    // Clean up download directory
    fs.rmSync(tempDownloadDir, { recursive: true, force: true });
    const endTime = new Date();
    const processingTimeMs = endTime.getTime() - startTime.getTime();
    const processingTimeSec = (processingTimeMs / 1000).toFixed(2);
    console.log(`  Total Processing time: ${processingTimeSec} seconds`);
    console.log("=".repeat(80));
    process.exit(0);
  }
}

main().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});
