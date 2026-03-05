import {
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import dotenv from "dotenv";

import { processWithQueue } from "./queue-worker";

dotenv.config();

interface UploadToS3Params {
  content: string | Buffer;
  key: string;
  contentType?: string;
}

interface FetchFromS3Params {
  key: string;
  asBuffer?: boolean;
}

interface S3Config {
  region: string;
  bucket: string;
  credentials: {
    accessKeyId: string;
    secretAccessKey: string;
  };
  endpoint?: string;
}

function getS3Config(): S3Config {
  const region = process.env.AWS_REGION ?? "us-east-1";
  const bucket = process.env.S3_BUCKET_NAME ?? "aiox-data";
  const accessKeyId = process.env.AWS_ACCESS_KEY_ID ?? "";
  const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY ?? "";
  const endpoint = process.env.S3_ENDPOINT;

  if (!accessKeyId || !secretAccessKey) {
    throw new Error(
      "AWS credentials not found. Please set AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY in .env.development"
    );
  }

  return {
    region,
    bucket,
    credentials: {
      accessKeyId,
      secretAccessKey,
    },
    endpoint,
  };
}

let s3Client: S3Client | null = null;

function getS3Client(): S3Client {
  if (s3Client) {
    return s3Client;
  }

  const config = getS3Config();

  s3Client = new S3Client({
    region: config.region,
    credentials: config.credentials,
    ...(config.endpoint && { endpoint: config.endpoint }),
  });

  return s3Client;
}

export async function uploadToS3({
  content,
  key,
  contentType,
}: UploadToS3Params): Promise<string | null> {
  try {
    const config = getS3Config();
    const client = getS3Client();

    // Convert content to proper Buffer, handling various input types
    // When passed through BullMQ (JSON serialization), Buffers become {type: "Buffer", data: [...]}
    let body: Buffer;
    if (typeof content === "string") {
      body = Buffer.from(content, "utf-8");
    } else if (Buffer.isBuffer(content)) {
      body = content;
    } else {
      // Handle serialized Buffer from BullMQ JSON serialization
      // Buffers become {type: "Buffer", data: [...]} after JSON serialization
      const maybeSerializedBuffer = content as unknown;
      if (
        maybeSerializedBuffer &&
        typeof maybeSerializedBuffer === "object" &&
        "type" in maybeSerializedBuffer &&
        (maybeSerializedBuffer as { type: string }).type === "Buffer" &&
        "data" in maybeSerializedBuffer &&
        Array.isArray((maybeSerializedBuffer as { data: number[] }).data)
      ) {
        body = Buffer.from((maybeSerializedBuffer as { data: number[] }).data);
      } else {
        // Fallback: try to create Buffer from any other type
        body = Buffer.from(content as Buffer);
      }
    }

    // Determine content type if not provided
    let finalContentType = contentType;
    if (!finalContentType) {
      if (key.endsWith(".json")) {
        finalContentType = "application/json; charset=utf-8";
      } else if (key.endsWith(".md")) {
        finalContentType = "text/markdown; charset=utf-8";
      } else if (key.endsWith(".txt")) {
        finalContentType = "text/plain; charset=utf-8";
      } else {
        finalContentType = "application/octet-stream";
      }
    }

    const command = new PutObjectCommand({
      Bucket: config.bucket,
      Key: key,
      Body: body,
      ContentType: finalContentType,
      ACL: "public-read",
    });

    await client.send(command);

    // Construct the public URL
    const url = config.endpoint
      ? `${config.endpoint}/${config.bucket}/${key}`
      : `https://${config.bucket}.s3.${config.region}.amazonaws.com/${key}`;

    //console.log(`✓ Uploaded to S3: s3://${config.bucket}/${key}`);

    return url;
  } catch (error) {
    // Log error but don't throw - S3 upload is best effort
    console.error(
      `✗ Failed to upload to S3 (${key}):`,
      error instanceof Error ? error.message : error
    );
    return null;
  }
}

/**
 * Fetch a file from S3 by key
 * @param key The S3 object key
 * @param asBuffer If true, returns Buffer; otherwise returns string (default: false)
 * @returns The file content as Buffer or string, or null if fetch fails
 */
export async function fetchFromS3({
  key,
  asBuffer = false,
}: FetchFromS3Params): Promise<Buffer | string | null> {
  try {
    const config = getS3Config();
    const client = getS3Client();

    const command = new GetObjectCommand({
      Bucket: config.bucket,
      Key: key,
    });

    const response = await client.send(command);

    if (!response.Body) {
      console.error(`✗ No content found for S3 key: ${key}`);
      return null;
    }

    // Convert the readable stream to Buffer
    const chunks: Uint8Array[] = [];
    for await (const chunk of response.Body as AsyncIterable<Uint8Array>) {
      chunks.push(chunk);
    }
    const buffer = Buffer.concat(chunks);

    if (asBuffer) {
      return buffer;
    }

    // Return as string (UTF-8)
    return buffer.toString("utf-8");
  } catch (error) {
    console.error(
      `✗ Failed to fetch from S3 (${key}):`,
      error instanceof Error ? error.message : error
    );
    return null;
  }
}

interface ListObjectsParams {
  prefix?: string;
}

interface S3Object {
  key: string;
  size: number;
  lastModified?: Date;
}

/**
 * List objects in S3 bucket with optional prefix filter
 * @param prefix Optional prefix to filter objects (e.g., "markdown/")
 * @returns Array of S3 object metadata
 */
export async function listObjectsFromS3({
  prefix = "",
}: ListObjectsParams = {}): Promise<S3Object[]> {
  try {
    const config = getS3Config();
    const client = getS3Client();

    const objects: S3Object[] = [];
    let continuationToken: string | undefined;

    // Handle pagination - S3 returns max 1000 objects per request
    do {
      const command = new ListObjectsV2Command({
        Bucket: config.bucket,
        Prefix: prefix,
        ContinuationToken: continuationToken,
      });

      const response = await client.send(command);

      if (response.Contents) {
        for (const item of response.Contents) {
          if (item.Key && item.Size !== undefined) {
            objects.push({
              key: item.Key,
              size: item.Size,
              lastModified: item.LastModified,
            });
          }
        }
      }

      continuationToken = response.NextContinuationToken;
    } while (continuationToken);

    return objects;
  } catch (error) {
    console.error(
      `✗ Failed to list objects from S3 (prefix: ${prefix}):`,
      error instanceof Error ? error.message : error
    );
    return [];
  }
}

export function shouldUploadToS3(): boolean {
  // Check if --no-s3 flag is present
  if (process.argv.includes("--no-s3")) {
    return false;
  }

  // Check if AWS credentials are available
  const accessKeyId =
    process.env.AWS_ACCESS_KEY_ID ?? process.env.ACCESS_KEY_ID;
  const secretAccessKey =
    process.env.AWS_SECRET_ACCESS_KEY ?? process.env.SECRET_ACCESS_KEY;

  return !!(accessKeyId && secretAccessKey);
}

interface BatchUploadItem {
  content: string | Buffer;
  key: string;
  contentType?: string;
}

export interface BatchUploadResult {
  key: string;
  url: string | null;
  success: boolean;
  error?: string;
}

/**
 * Upload multiple files to S3 in parallel for better performance.
 * Uses BullMQ worker queue for concurrent processing.
 * @param items Array of items to upload
 * @param concurrency Maximum number of concurrent uploads (default: 50)
 * @returns Array of results with success status and URLs
 */
export async function batchUploadToS3(
  items: BatchUploadItem[],
  concurrency = 5 // Conservative for memory-constrained environments (was 50)
): Promise<BatchUploadResult[]> {
  return processWithQueue<BatchUploadItem, BatchUploadResult>(
    "s3-upload",
    items,
    async (item) => {
      try {
        const url = await uploadToS3(item);
        return {
          key: item.key,
          url,
          success: url !== null,
        };
      } catch (error) {
        return {
          key: item.key,
          url: null,
          success: false,
          error: error instanceof Error ? error.message : String(error),
        };
      }
    },
    { concurrency }
  );
}

interface BatchFetchItem {
  key: string;
  asBuffer?: boolean;
}

interface BatchFetchResult {
  key: string;
  content: Buffer | string | null;
  success: boolean;
  error?: string;
}

/**
 * Fetch multiple files from S3 in parallel for better performance.
 * Uses BullMQ worker queue for concurrent processing.
 * @param items Array of items to fetch
 * @param concurrency Maximum number of concurrent fetches (default: 50)
 * @returns Array of results with content
 */
export async function batchFetchFromS3(
  items: BatchFetchItem[],
  concurrency = 50
): Promise<BatchFetchResult[]> {
  return processWithQueue<BatchFetchItem, BatchFetchResult>(
    "s3-fetch",
    items,
    async (item) => {
      try {
        const content = await fetchFromS3({
          key: item.key,
          asBuffer: item.asBuffer,
        });
        return {
          key: item.key,
          content,
          success: content !== null,
        };
      } catch (error) {
        return {
          key: item.key,
          content: null,
          success: false,
          error: error instanceof Error ? error.message : String(error),
        };
      }
    },
    { concurrency }
  );
}
