import { deleteExpiredEntries } from "@/server/data-access/semantic-cache";
import { logger } from "@/server/logger";

export async function cleanupExpiredCache(): Promise<number> {
  const count = await deleteExpiredEntries();

  if (count > 0) {
    logger.info({
      event: "semantic_cache_cleanup",
      deletedCount: count,
    });
  }

  return count;
}
