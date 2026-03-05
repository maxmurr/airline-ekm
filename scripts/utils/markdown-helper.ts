import fs from "fs/promises";
import path from "path";

export interface SplitMarkdownOptions {
  inputPath: string; // Path to source markdown file
  batchSize: number; // Pages per batch (e.g., 1000)
  outputDir?: string; // Default: "tmp" in project root
}

export interface SplitMarkdownResult {
  filePath: string; // Local path to split markdown
  startPage: number; // Starting page (1-indexed)
  endPage: number; // Ending page (inclusive)
  pageCount: number; // Number of pages in this split
}

/**
 * Split a markdown file into multiple smaller files based on page count tags.
 * Assumes markdown contains <page_count>N</page_count> tags at the end of each page.
 *
 * @param options SplitMarkdownOptions
 * @returns Array of SplitMarkdownResult with metadata for each split file
 */
export async function splitMarkdownByPageCount(
  options: SplitMarkdownOptions
): Promise<SplitMarkdownResult[]> {
  const { inputPath, batchSize, outputDir = "tmp" } = options;

  // Validate inputs
  if (!inputPath) {
    throw new Error("Input path is required");
  }

  if (batchSize <= 0) {
    throw new Error("Batch size must be greater than 0");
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

  console.log(`Splitting markdown: ${inputPath}`);
  console.log(`  Filename: ${filename}`);
  console.log(`  Batch size: ${batchSize} pages`);

  // Read the markdown file
  let content: string;
  try {
    content = await fs.readFile(inputPath, "utf-8");
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    throw new Error(`Failed to read markdown file: ${errorMessage}`);
  }

  // Parse pages by <page_count>N</page_count> tags
  const pageRegex = /<page_count>(\d+)<\/page_count>/g;
  const pages: Array<{ pageNumber: number; endIndex: number }> = [];

  let match: RegExpExecArray | null;
  while ((match = pageRegex.exec(content)) !== null) {
    const pageNumberMatch = match[1];
    if (!pageNumberMatch) continue;
    const pageNumber = parseInt(pageNumberMatch, 10);
    const endIndex = match.index + match[0].length;
    pages.push({ pageNumber, endIndex });
  }

  if (pages.length === 0) {
    throw new Error(
      "No page_count tags found in markdown. Expected format: <page_count>N</page_count>"
    );
  }

  console.log(`  Total pages found: ${pages.length}`);

  // Resolve output directory to absolute path
  const projectRoot = process.cwd();
  const absoluteOutputDir = path.isAbsolute(outputDir)
    ? outputDir
    : path.join(projectRoot, outputDir);

  // Create nested folder for this specific file's splits
  const splitFolderName = `${filename}-splits`;
  const splitFolder = path.join(absoluteOutputDir, splitFolderName);

  console.log(`  Output: ${splitFolder}/`);

  // Create output directory if it doesn't exist
  try {
    await fs.mkdir(splitFolder, { recursive: true });
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    throw new Error(`Failed to create output directory: ${errorMessage}`);
  }

  // Clean all files in split folder
  try {
    const files = await fs.readdir(splitFolder);
    if (files.length > 0) {
      console.log(
        `  Cleaning ${files.length} existing file(s) in split folder...`
      );
      await Promise.all(
        files.map((file) =>
          fs.unlink(path.join(splitFolder, file)).catch((err) => {
            const errorMessage =
              err instanceof Error ? err.message : String(err);
            console.warn(`  ✗ Could not delete ${file}: ${errorMessage}`);
          })
        )
      );
    }
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.warn(`  ✗ Failed to clean split folder: ${errorMessage}`);
  }

  // Calculate number of splits
  const numSplits = Math.ceil(pages.length / batchSize);
  console.log(`  Creating ${numSplits} split(s)...`);

  const results: SplitMarkdownResult[] = [];

  // Split markdown into batches
  for (let i = 0; i < numSplits; i++) {
    const startPageIndex = i * batchSize; // 0-indexed in array
    const endPageIndex = Math.min((i + 1) * batchSize - 1, pages.length - 1); // inclusive, 0-indexed

    const startPageData = pages[startPageIndex];
    const endPageData = pages[endPageIndex];

    if (!startPageData || !endPageData) {
      console.warn(`Skipping batch ${i + 1}: missing page data`);
      continue;
    }

    const startPage = startPageData.pageNumber; // actual page number from tag
    const endPage = endPageData.pageNumber; // actual page number from tag
    const pageCount = endPageIndex - startPageIndex + 1;

    // Extract content for this batch
    const prevPageData = startPageIndex > 0 ? pages[startPageIndex - 1] : null;
    const startContentIndex = i === 0 ? 0 : (prevPageData?.endIndex ?? 0);
    const endContentIndex = endPageData.endIndex;
    const batchContent = content.slice(startContentIndex, endContentIndex);

    // Generate filename for this split
    const splitFilename = `${filename}-${startPage}-${endPage}.md`;
    const splitPath = path.join(splitFolder, splitFilename);

    // Save split markdown
    try {
      await fs.writeFile(splitPath, batchContent, "utf-8");
      console.log(`  ✓ ${splitFilename} (${pageCount} pages)`);
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      throw new Error(
        `Failed to save split markdown ${splitFilename}: ${errorMessage}`
      );
    }

    results.push({
      filePath: splitPath,
      startPage,
      endPage,
      pageCount,
    });
  }

  console.log(`✓ Created ${results.length} split markdown file(s)`);

  return results;
}
