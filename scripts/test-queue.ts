#!/usr/bin/env bun
/**
 * Test BullMQ queue processing with Redis
 */
import { processWithQueue } from "./utils/queue-worker.js";

console.log("Testing BullMQ queue worker...\n");

// Create test data (simulate 10 pages)
const testData = Array.from({ length: 10 }, (_, i) => ({
  pageNumber: i + 1,
  content: `Test content for page ${i + 1}`,
}));

// Process with queue
const results = await processWithQueue(
  "test-queue",
  testData,
  async (data) => {
    // Simulate OCR processing with random delay
    await new Promise((resolve) =>
      setTimeout(resolve, Math.random() * 100 + 50)
    );
    return {
      pageNumber: data.pageNumber,
      processed: data.content.toUpperCase(),
    };
  },
  {
    concurrency: 4,
    progressInterval: 2,
    metadata: {
      testRun: true,
    },
  }
);

console.log(`\n✓ Processed ${results.length} items`);
console.log("First result:", results[0]);
console.log("Last result:", results[results.length - 1]);

// Verify order is preserved
const isOrdered = results.every((r, i) => r.pageNumber === i + 1);
console.log(`✓ Results in correct order: ${isOrdered}`);

process.exit(0);
