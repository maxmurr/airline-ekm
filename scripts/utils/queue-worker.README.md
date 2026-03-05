# BullMQ Queue Worker Utility

A reusable utility for concurrent job processing using BullMQ with Redis.

## Requirements

- Redis server running (default: `localhost:6379`)
- Dependencies: `bullmq`, `ioredis`

## Usage

```ts
import { processWithQueue } from "./utils/queue-worker.js";

const results = await processWithQueue(
  "my-queue-name", // Unique queue name
  items, // Array of items to process
  async (data, job) => {
    // Processor function
    // Process each item
    return result;
  },
  { concurrency: 8 } // Options
);
```

## Options

| Option        | Type     | Default     | Description                      |
| ------------- | -------- | ----------- | -------------------------------- |
| `concurrency` | `number` | `8`         | Number of parallel workers       |
| `redis.host`  | `string` | `localhost` | Redis host (or `REDIS_HOST` env) |
| `redis.port`  | `number` | `6379`      | Redis port (or `REDIS_PORT` env) |

## Features

- Results returned in original input order
- Automatic cleanup of queue and connections
- Error handling per job (failures don't block other jobs)
- Clears previous queue jobs on start

## Example: PDF OCR

```ts
const ocrResults = await processWithQueue(
  "pdf-ocr-pages",
  imageFiles.map((imagePath, i) => ({ imagePath, pageNumber: i + 1 })),
  async (data) => await ocrPage(client, data.imagePath, data.pageNumber),
  { concurrency: 8 }
);
```
