import { env } from "@/env";
import { clearSemanticCache } from "@/server/cache";
import { embedChunks } from "@/server/search";

// Parse CLI arguments
const args = process.argv.slice(2);
const resume = args.includes("--resume") || args.includes("-r");

console.log("=== Embedding Pipeline ===");
if (resume) {
  console.log("Mode: Resume (will continue from last checkpoint)\n");
} else {
  console.log("Mode: Fresh start (will delete existing embeddings)\n");
  try {
    await clearSemanticCache();
    console.log("Cleared semantic cache\n");
  } catch (error) {
    console.warn(
      `Failed to clear semantic cache: ${error instanceof Error ? error.message : "Unknown error"}`
    );
  }
}

const stats = await embedChunks({ resume });

console.log("\n=== Complete ===");
console.log(`Total chunks: ${stats.total}`);
console.log(`Embedded: ${stats.embedded}`);
console.log(`Batches: ${stats.batches}`);
console.log(`Duration: ${(stats.durationMs / 1000).toFixed(2)}s`);
console.log(`Retries: ${stats.retries}`);
if (stats.resumed) {
  console.log(`Resumed: Yes`);
}

// Revalidate cache after embedding
console.log("\n=== Revalidating Cache ===");
try {
  const response = await fetch(`${env.BASE_URL}/api/revalidate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ secret: env.REVALIDATE_SECRET }),
  });

  if (response.ok) {
    const result = (await response.json()) as {
      tags: string[];
      semanticCacheCleared: boolean;
    };
    console.log(`Cache revalidated: ${result.tags.join(", ")}`);
    if (result.semanticCacheCleared) {
      console.log("Semantic cache cleared via revalidation endpoint");
    }
  } else {
    console.warn(
      `Cache revalidation failed: ${response.status} ${response.statusText}`
    );
    console.warn(
      "Note: Revalidation requires the Next.js server to be running"
    );
  }
} catch (error) {
  console.warn(
    `Cache revalidation skipped: ${error instanceof Error ? error.message : "Unknown error"}`
  );
  console.warn("Note: Revalidation requires the Next.js server to be running");
}
