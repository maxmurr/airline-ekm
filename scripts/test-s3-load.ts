#!/usr/bin/env bun
/**
 * Test script to verify S3 document loading functionality
 * Usage: bun run scripts/test-s3-load.ts
 */
import { loadDocuments } from "../src/server/search/chunks";

async function testS3Loading() {
  console.log("🧪 Testing S3 document loading...\n");

  try {
    const documents = await loadDocuments();

    console.log("\n📊 Summary:");
    console.log(`Total documents loaded: ${documents.length}`);

    if (documents.length > 0) {
      console.log("\n📄 Documents:");
      documents.forEach((doc, index) => {
        const preview = doc.content.substring(0, 100).replace(/\n/g, " ");
        console.log(
          `  ${index + 1}. ${doc.documentId} (${doc.content.length} chars)`
        );
        console.log(`     Preview: ${preview}...`);
      });
    }

    console.log("\n✅ Test completed successfully!");
    process.exit(0);
  } catch (error) {
    console.error("\n❌ Test failed:");
    console.error(error);
    process.exit(1);
  }
}

await testS3Loading();
