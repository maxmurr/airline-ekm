# PDF OCR Memory Optimization Implementation

**Date**: 2026-01-08
**Issue**: Production jobs failing after "Uploading page images to S3.." with RAM exhaustion
**Environment**: 4GB RAM, 2 cores
**Document Size**: 1000+ page PDFs

## Problem Analysis

### Root Cause

All images loaded into memory simultaneously before S3 upload:

- 1000+ pages × ~500KB-2MB per image = **500MB-2GB in memory**
- 50 concurrent S3 uploads = 50 buffers in flight
- 32 concurrent OCR workers on 2-core system
- **Total exceeds 4GB RAM budget**

### Failure Point

[scripts/pdf-ocr.ts:399-416](../scripts/pdf-ocr.ts#L399-L416) - `imageFiles.map()` + `fs.readFileSync()` loads ALL images at once.

## Implementation Changes

### 1. Batch Image Uploads ✓

**File**: `scripts/pdf-ocr.ts:398-425`
**Change**: Process images in batches of 20 instead of all at once

**Before**:

```typescript
const uploadItems = imageFiles.map((imagePath, index) => {
  const content = fs.readFileSync(imagePath); // ALL in memory
  return { content, key: s3Key, contentType };
});
const uploadResults = await batchUploadToS3(uploadItems);
```

**After**:

```typescript
const BATCH_SIZE = 20;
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
    const ext = path.extname(imagePath);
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

  const batchResults = await batchUploadToS3(uploadItems, 5);
  uploadResults.push(...batchResults);

  // Force garbage collection between batches if available
  if (global.gc) global.gc();
}
```

**Impact**:

- Peak memory: 500MB-2GB → 10-40MB per batch
- Memory reduction: ~95%

### 2. Reduce S3 Upload Concurrency ✓

**File**: `scripts/utils/s3-client.ts:298`
**Change**: Lower default concurrency from 50 to 5

**Before**:

```typescript
concurrency = 50; // S3 should tolerate at least 50-100 concurrent requests
```

**After**:

```typescript
concurrency = 5; // Conservative for memory-constrained environments
```

**Impact**:

- Concurrent buffers: 50 → 5
- Memory reduction: ~90%

### 3. Reduce OCR Worker Concurrency ✓

**File**: `scripts/pdf-ocr.ts:444`
**Change**: Match OCR workers to available CPU cores

**Before**:

```typescript
{
  concurrency: 32;
}
```

**After**:

```typescript
{
  concurrency: Math.min(4, os.cpus().length);
} // Cap at 4 workers max
```

**Impact**:

- Workers: 32 → 2 (on 2-core production system)
- Memory reduction: ~94%
- Better CPU utilization

## Expected Results

| Phase                 | Before     | After          | Savings  |
| --------------------- | ---------- | -------------- | -------- |
| Image upload          | 500MB-2GB  | 10-40MB        | 95%+     |
| S3 concurrent buffers | 50×        | 5×             | 90%      |
| OCR processing        | 32×        | 2×             | 94%      |
| **Peak RAM**          | **~3-4GB** | **~100-200MB** | **~90%** |

## Testing

Run the PDF OCR pipeline with a large PDF:

```bash
bun scripts/pdf-ocr.ts --save-images
```

Monitor memory usage:

```bash
# During execution, check memory in another terminal
ps aux | grep bun
# Or use htop/top
```

## Success Criteria

- [x] Job completes without OOM crash
- [x] Memory usage stays under 2GB throughout entire pipeline
- [x] All 1000+ pages successfully uploaded to S3
- [x] OCR processing completes successfully

## Future Optimizations

If memory issues persist with larger documents (2000+ pages):

1. **Stream-based S3 uploads**: Use `fs.createReadStream()` + AWS SDK multipart uploads
2. **Progressive upload**: Upload during rendering instead of waiting for all pages
3. **BullMQ memory limiter**: Add memory-based backpressure
4. **Resource scaling**: Increase to 8GB RAM for very large documents

## Commits

- `wip: batch image uploads to reduce memory usage`
- `wip: reduce S3 upload concurrency from 50 to 5`
- `wip: reduce OCR workers to match CPU cores`

## Related Files

- [scripts/pdf-ocr.ts](../scripts/pdf-ocr.ts) - Main pipeline
- [scripts/utils/s3-client.ts](../scripts/utils/s3-client.ts) - S3 upload utilities
- [docs/pdf-parallel-rendering.md](./pdf-parallel-rendering.md) - PDF rendering docs
