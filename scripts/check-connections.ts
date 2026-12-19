import Redis from "ioredis";
import { Pool } from "pg";
import { env } from "../src/lib/env";

const pool = new Pool({ connectionString: env.DATABASE_URL_POOLED });
const redis = new Redis(env.REDIS_URL!, {
  lazyConnect: true,
  maxRetriesPerRequest: 1,
  retryStrategy: () => null,
});

try {
  const result = await pool.query<{ ok: number }>("select 1 as ok");
  if (result.rows[0]?.ok !== 1) {
    throw new Error("PostgreSQL check failed");
  }

  await redis.connect();
  if ((await redis.ping()) !== "PONG") {
    throw new Error("Redis check failed");
  }

  console.log("OK: PostgreSQL + Redis connected");
} finally {
  await pool.end();
  redis.disconnect();
}
