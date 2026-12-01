import { Redis } from "ioredis";

/** Redis only ever speeds things up, so a slow or absent server is cut off after 200 ms. */
export const REDIS_TIMEOUT_MS = 200;

export function createRedis(url: string): Redis {
  const redis = new Redis(url, {
    commandTimeout: REDIS_TIMEOUT_MS,
    connectTimeout: REDIS_TIMEOUT_MS,
    maxRetriesPerRequest: 1,
    retryStrategy: (attempt) => Math.min(attempt * 200, 2000),
  });
  // Errors surface on each command; without a listener ioredis would also log every reconnect.
  redis.on("error", () => undefined);
  return redis;
}
