import * as fs from "fs";
import * as path from "path";
import { fileURLToPath } from "url";
import type { Job } from "bullmq";
import { Queue, Worker } from "bullmq";
import IORedis from "ioredis";

// ESM compatibility for __dirname
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Redis connection configuration
const REDIS_HOST = process.env.REDIS_HOST ?? "localhost";
const REDIS_PORT = parseInt(process.env.REDIS_PORT ?? "6379", 10);

/**
 * Job data wrapper that includes the original index for ordering results
 */
interface IndexedJobData<T> {
  index: number;
  data: T;
}

/**
 * Result wrapper that includes the original index
 */
interface IndexedResult<R> {
  index: number;
  result: R;
}

/**
 * Metadata passed by the caller for logging purposes
 */
export interface QueueMetadata {
  /** Input directory path */
  inputDir?: string;
  /** Output directory path */
  outputDir?: string;
  /** Any additional custom metadata */
  [key: string]: string | number | boolean | undefined;
}

/**
 * Options for the queue processor
 */
export interface ProcessWithQueueOptions {
  /** Number of concurrent jobs (default: 8) */
  concurrency?: number;
  /** Redis connection options */
  redis?: {
    host?: string;
    port?: number;
  };
  /** Log progress every N completed jobs (default: 100, set to 0 to disable) */
  progressInterval?: number;
  /** Metadata to include in the worker log */
  metadata?: QueueMetadata;
}

/**
 * Process an array of items concurrently using BullMQ workers.
 * Results are returned in the same order as the input array.
 *
 * @param queueName - Name of the queue (should be unique per operation type)
 * @param items - Array of items to process
 * @param processor - Async function to process each item
 * @param options - Configuration options
 * @returns Array of results in the same order as input
 *
 * @example
 * ```ts
 * const results = await processWithQueue(
 *   "ocr-pages",
 *   imageFiles.map((path, i) => ({ path, pageNum: i + 1 })),
 *   async (job) => {
 *     return await ocrPage(client, job.path, job.pageNum);
 *   },
 *   { concurrency: 8 }
 * );
 * ```
 */
/**
 * Write worker log to file
 */
function writeWorkerLog(
  queueName: string,
  startTime: Date,
  endTime: Date,
  totalJobs: number,
  failedJobs: number,
  metadata?: QueueMetadata
): void {
  const logDir = path.join(__dirname, "..", "worker-log");

  // Ensure log directory exists
  if (!fs.existsSync(logDir)) {
    fs.mkdirSync(logDir, { recursive: true });
  }

  const processingTimeMs = endTime.getTime() - startTime.getTime();
  const processingTimeSec = (processingTimeMs / 1000).toFixed(2);

  const timestamp = startTime.toISOString().replace(/[:.]/g, "-");
  const logFileName = `${queueName}_${timestamp}.txt`;
  const logPath = path.join(logDir, logFileName);

  const lines: string[] = [
    `Queue Worker Log`,
    `================`,
    ``,
    `Queue Name: ${queueName}`,
    `Start Time: ${startTime.toISOString()}`,
    `End Time: ${endTime.toISOString()}`,
    `Processing Time: ${processingTimeSec}s (${processingTimeMs}ms)`,
    ``,
    `Jobs Summary`,
    `------------`,
    `Total Jobs: ${totalJobs}`,
    `Completed: ${totalJobs - failedJobs}`,
    `Failed: ${failedJobs}`,
    ``,
  ];

  if (metadata && Object.keys(metadata).length > 0) {
    lines.push(`Metadata`, `--------`);
    for (const [key, value] of Object.entries(metadata)) {
      if (value !== undefined) {
        lines.push(`${key}: ${value}`);
      }
    }
    lines.push(``);
  }

  fs.writeFileSync(logPath, lines.join("\n"), "utf-8");
  console.log(`📝 Worker log written to: ${logPath}`);
}

export async function processWithQueue<TData, TResult>(
  queueName: string,
  items: TData[],
  processor: (data: TData, job: Job<IndexedJobData<TData>>) => Promise<TResult>,
  options: ProcessWithQueueOptions = {}
): Promise<TResult[]> {
  const { concurrency = 8, redis, progressInterval = 100, metadata } = options;
  const redisHost = redis?.host ?? REDIS_HOST;
  const redisPort = redis?.port ?? REDIS_PORT;
  const startTime = new Date();

  // Create Redis connections - one for queue, one for worker
  const queueConnection = new IORedis({
    host: redisHost,
    port: redisPort,
    maxRetriesPerRequest: null, // Required for BullMQ
  });

  const workerConnection = new IORedis({
    host: redisHost,
    port: redisPort,
    maxRetriesPerRequest: null, // Required for BullMQ
  });

  const queue = new Queue<IndexedJobData<TData>>(queueName, {
    connection: queueConnection,
  });
  const results: IndexedResult<TResult>[] = [];
  const totalJobs = items.length;
  let completedJobs = 0;
  let failedJobs = 0;

  return new Promise<TResult[]>((resolve, reject) => {
    // Create the worker with its own connection
    const worker = new Worker<IndexedJobData<TData>, TResult>(
      queueName,
      async (job) => {
        const result = await processor(job.data.data, job);
        return result;
      },
      {
        connection: workerConnection,
        concurrency,
      }
    );

    // Handle job completion
    worker.on("completed", (job, result) => {
      if (job) {
        results.push({ index: job.data.index, result });
        completedJobs++;

        // Log progress in batches to avoid flooding the console
        if (progressInterval > 0) {
          if (completedJobs === totalJobs) {
            console.log(
              `✓ Completed ${completedJobs}/${totalJobs} jobs (100%)`
            );
          } else if (completedJobs % progressInterval === 0) {
            const pct = ((completedJobs / totalJobs) * 100).toFixed(1);
            console.log(
              `  Processing: ${completedJobs}/${totalJobs} jobs (${pct}%)`
            );
          }
        }

        if (completedJobs === totalJobs) {
          void cleanup().catch((err: unknown) => {
            console.error("Cleanup error:", err);
            reject(new Error(err instanceof Error ? err.message : String(err)));
          });
        }
      }
    });

    // Handle job failure
    worker.on("failed", (job, error) => {
      console.error(`Job ${job?.id} failed:`, error.message);
      // Still count as completed to avoid hanging
      completedJobs++;
      failedJobs++;

      if (completedJobs === totalJobs) {
        void cleanup().catch((err: unknown) => {
          console.error("Cleanup error:", err);
          reject(new Error(err instanceof Error ? err.message : String(err)));
        });
      }
    });

    // Handle worker errors
    worker.on("error", (error) => {
      console.error("Worker error:", error);
    });

    // Cleanup function
    const cleanup = async () => {
      try {
        // Close worker first (stops processing)
        await worker.close();
        // Close queue
        await queue.close();
        // Close both Redis connections
        await workerConnection.quit();
        await queueConnection.quit();

        // Write worker log
        const endTime = new Date();
        writeWorkerLog(
          queueName,
          startTime,
          endTime,
          totalJobs,
          failedJobs,
          metadata
        );

        // Sort results by original index and extract just the results
        const sortedResults = results
          .sort((a, b) => a.index - b.index)
          .map((r) => r.result);

        resolve(sortedResults);
      } catch (error) {
        console.error("Cleanup failed:", error);
        reject(
          new Error(error instanceof Error ? error.message : String(error))
        );
      }
    };

    void (async () => {
      try {
        // Clear any existing jobs from previous runs
        await queue.obliterate({ force: true });

        // Add all jobs to the queue
        const jobs = items.map((data, index) => ({
          name: `job-${index}`,
          data: { index, data },
        }));

        await queue.addBulk(jobs);
      } catch (error) {
        await cleanup();
        reject(
          new Error(error instanceof Error ? error.message : String(error))
        );
      }
    })();
  });
}
