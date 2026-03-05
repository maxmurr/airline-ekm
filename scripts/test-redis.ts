#!/usr/bin/env bun
/**
 * Simple Redis connectivity test
 */
import IORedis from "ioredis";

const redisHost = process.env.REDIS_HOST ?? "localhost";
const redisPort = parseInt(process.env.REDIS_PORT ?? "6379", 10);

console.log(`Testing Redis connection at ${redisHost}:${redisPort}...`);

const redis = new IORedis({
  host: redisHost,
  port: redisPort,
  maxRetriesPerRequest: null,
});

try {
  const pong = await redis.ping();
  console.log(`✓ Redis PING: ${pong}`);

  // Test set/get
  await redis.set("test-key", "test-value");
  const value = await redis.get("test-key");
  console.log(`✓ Redis SET/GET: ${value}`);

  // Test info
  const info = await redis.info("server");
  const versionMatch = /redis_version:([^\r\n]+)/.exec(info);
  if (versionMatch?.[1]) {
    console.log(`✓ Redis version: ${versionMatch[1]}`);
  }

  console.log("\n✓ All Redis tests passed!");
  await redis.quit();
  process.exit(0);
} catch (error) {
  console.error("❌ Redis test failed:");
  console.error(error);
  await redis.quit();
  process.exit(1);
}
