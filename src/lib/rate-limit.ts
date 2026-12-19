import { ApiError } from "@/lib/api";
import { getRedis } from "@/lib/redis";

export type RateLimitResult = {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
};

// ponytail: fixed window counter; swap to a sliding window script only if bursty abuse shows up.
export async function checkRateLimit(
  route: string,
  ip: string,
  limit: number,
  windowSeconds: number,
): Promise<RateLimitResult> {
  const key = `examing:rl:${route}:${ip}`;
  const redis = getRedis();
  const count = await redis.incr(key);
  if (count === 1) {
    await redis.expire(key, windowSeconds);
  }
  const allowed = count <= limit;
  return {
    allowed,
    remaining: Math.max(0, limit - count),
    retryAfterSeconds: allowed ? 0 : windowSeconds,
  };
}

export async function enforceRateLimit(
  route: string,
  ip: string,
  limit: number,
  windowSeconds: number,
): Promise<void> {
  const result = await checkRateLimit(route, ip, limit, windowSeconds);
  if (!result.allowed) {
    throw new ApiError(429, "RATE_LIMITED", "Too many requests. Please wait a while.", {
      "Retry-After": String(result.retryAfterSeconds),
    });
  }
}
