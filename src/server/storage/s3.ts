import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

import { env } from "@/env";

/** Default presigned URL expiration time in seconds (2 minutes) */
const PRESIGNED_URL_EXPIRATION_SECONDS = 120;

// Lazy-initialized S3 client
let s3Client: S3Client | null = null;

function getS3Client(): S3Client {
  s3Client ??= new S3Client({
    region: env.AWS_REGION,
    endpoint: env.S3_ENDPOINT, // Custom endpoint for S3-compatible services
    forcePathStyle: !!env.S3_ENDPOINT, // Required for most S3-compatible services
    credentials:
      env.AWS_ACCESS_KEY_ID && env.AWS_SECRET_ACCESS_KEY
        ? {
            accessKeyId: env.AWS_ACCESS_KEY_ID,
            secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
          }
        : undefined, // Use default credentials chain if not provided
  });
  return s3Client;
}

/**
 * Construct the S3 key for a page image.
 * Pattern: {documentId}/page_{pageNumber}.jpg
 */
function getPageImageKey(documentId: string, pageNumber: number): string {
  return `datasets/${documentId}/page_${pageNumber}.png`;
}

/**
 * Fetch a page image from S3 and return it as a base64 data URL.
 * Returns null if the image cannot be fetched or S3 is not configured.
 */
export async function getPageImageAsBase64(
  documentId: string,
  pageNumber: number
): Promise<string | null> {
  if (!env.S3_BUCKET_NAME) {
    console.warn("S3_BUCKET_NAME not configured, skipping image fetch");
    return null;
  }

  const key = getPageImageKey(documentId, pageNumber);

  try {
    const client = getS3Client();
    const command = new GetObjectCommand({
      Bucket: env.S3_BUCKET_NAME,
      Key: key,
    });

    const response = await client.send(command);

    if (!response.Body) {
      console.warn(`No body in S3 response for ${key}`);
      return null;
    }

    // Convert stream to buffer
    const chunks: Uint8Array[] = [];
    for await (const chunk of response.Body as AsyncIterable<Uint8Array>) {
      chunks.push(chunk);
    }
    const buffer = Buffer.concat(chunks);

    // Determine content type (default to jpeg)
    const contentType = response.ContentType ?? "image/jpeg";

    // Convert to base64 data URL
    const base64 = buffer.toString("base64");
    return `data:${contentType};base64,${base64}`;
  } catch (error) {
    console.error(`Failed to fetch image from S3: ${key}`, error);
    return null;
  }
}

/**
 * Fetch multiple page images from S3 in parallel.
 * Returns a map of pageNumber -> base64 data URL (or null if failed).
 */
export async function getPageImagesAsBase64(
  documentId: string,
  pageNumbers: number[]
): Promise<Map<number, string | null>> {
  const results = await Promise.all(
    pageNumbers.map(async (pageNumber) => {
      const base64 = await getPageImageAsBase64(documentId, pageNumber);
      return { pageNumber, base64 };
    })
  );

  return new Map(results.map((r) => [r.pageNumber, r.base64]));
}

/**
 * Generate a presigned URL for a page image in S3.
 * The URL is valid for a short time (default 2 minutes) to minimize exposure.
 * Returns null if S3 is not configured.
 */
export async function getPageImageAsPresignedUrl(
  documentId: string,
  pageNumber: number,
  expiresInSeconds: number = PRESIGNED_URL_EXPIRATION_SECONDS
): Promise<string | null> {
  if (!env.S3_BUCKET_NAME) {
    console.warn(
      "S3_BUCKET_NAME not configured, skipping presigned URL generation"
    );
    return null;
  }

  const key = getPageImageKey(documentId, pageNumber);

  try {
    const client = getS3Client();
    const command = new GetObjectCommand({
      Bucket: env.S3_BUCKET_NAME,
      Key: key,
    });

    const url = await getSignedUrl(client, command, {
      expiresIn: expiresInSeconds,
    });

    return url;
  } catch (error) {
    console.error(`Failed to generate presigned URL for ${key}`, error);
    return null;
  }
}

/** Default document download URL expiration time in seconds (5 minutes) */
const DOCUMENT_URL_EXPIRATION_SECONDS = 300;

/**
 * Generate a presigned URL for downloading the original document PDF.
 * Pattern: {S3_INPUT_PREFIX}/{documentId}.pdf
 * Returns null if S3 is not configured or document doesn't exist.
 */
export async function getDocumentAsPresignedUrl(
  documentId: string,
  expiresInSeconds: number = DOCUMENT_URL_EXPIRATION_SECONDS
): Promise<string | null> {
  if (!env.S3_BUCKET_NAME) {
    console.warn(
      "S3_BUCKET_NAME not configured, skipping document URL generation"
    );
    return null;
  }

  const key = `${env.S3_INPUT_PREFIX}/${documentId}.pdf`;

  try {
    const client = getS3Client();
    const command = new GetObjectCommand({
      Bucket: env.S3_BUCKET_NAME,
      Key: key,
    });

    const url = await getSignedUrl(client, command, {
      expiresIn: expiresInSeconds,
    });

    return url;
  } catch (error) {
    console.error(`Failed to generate presigned URL for document ${key}`, error);
    return null;
  }
}
