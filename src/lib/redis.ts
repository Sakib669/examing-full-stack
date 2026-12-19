import Redis from "ioredis";
import { env } from "@/lib/env";

export type RedisSetOptions = {
  ex?: number;
  exat?: number;
  nx?: boolean;
};

export interface RedisAdapter {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, options?: RedisSetOptions): Promise<string | null>;
  del(key: string): Promise<number>;
  incr(key: string): Promise<number>;
  expire(key: string, seconds: number): Promise<number>;
  pfadd(key: string, element: string): Promise<number>;
  pfcount(key: string): Promise<number>;
  ping(): Promise<string>;
}

function buildSetArgs(key: string, value: string, options?: RedisSetOptions): string[] {
  const args = ["SET", key, value];
  if (options?.ex) {
    args.push("EX", String(options.ex));
  }
  if (options?.exat) {
    args.push("EXAT", String(options.exat));
  }
  if (options?.nx) {
    args.push("NX");
  }
  return args;
}

class LocalRedisAdapter implements RedisAdapter {
  private readonly client: Redis;

  constructor(url: string) {
    this.client = new Redis(url, {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      connectTimeout: 3000,
    });
  }

  private async callArgs(args: Array<string | number>): Promise<unknown> {
    const [command, ...rest] = args;
    if (!command) {
      throw new Error("Redis command is required");
    }
    return this.client.call(String(command), ...rest);
  }

  async get(key: string): Promise<string | null> {
    const result = await this.callArgs(["GET", key]);
    return result === null || result === undefined ? null : String(result);
  }

  async set(key: string, value: string, options?: RedisSetOptions): Promise<string | null> {
    const result = await this.callArgs(buildSetArgs(key, value, options));
    return result === null || result === undefined ? null : String(result);
  }

  async del(key: string): Promise<number> {
    return Number(await this.callArgs(["DEL", key]));
  }

  async incr(key: string): Promise<number> {
    return Number(await this.callArgs(["INCR", key]));
  }

  async expire(key: string, seconds: number): Promise<number> {
    return Number(await this.callArgs(["EXPIRE", key, seconds]));
  }

  async pfadd(key: string, element: string): Promise<number> {
    return Number(await this.callArgs(["PFADD", key, element]));
  }

  async pfcount(key: string): Promise<number> {
    return Number(await this.callArgs(["PFCOUNT", key]));
  }

  async ping(): Promise<string> {
    const result = await this.callArgs(["PING"]);
    return String(result);
  }
}

class UpstashRedisAdapter implements RedisAdapter {
  constructor(
    private readonly url: string,
    private readonly token: string,
  ) {}

  private async command(args: Array<string | number>): Promise<unknown> {
    const response = await fetch(this.url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(args),
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) {
      throw new Error(`Upstash Redis request failed with ${response.status}`);
    }
    const payload = (await response.json()) as { result?: unknown; error?: string };
    if (payload.error) {
      throw new Error(`Upstash Redis error: ${payload.error}`);
    }
    return payload.result ?? null;
  }

  async get(key: string): Promise<string | null> {
    const result = await this.command(["GET", key]);
    return result === null || result === undefined ? null : String(result);
  }

  async set(key: string, value: string, options?: RedisSetOptions): Promise<string | null> {
    const result = await this.command(buildSetArgs(key, value, options));
    return result === null || result === undefined ? null : String(result);
  }

  async del(key: string): Promise<number> {
    return Number(await this.command(["DEL", key]));
  }

  async incr(key: string): Promise<number> {
    return Number(await this.command(["INCR", key]));
  }

  async expire(key: string, seconds: number): Promise<number> {
    return Number(await this.command(["EXPIRE", key, seconds]));
  }

  async pfadd(key: string, element: string): Promise<number> {
    return Number(await this.command(["PFADD", key, element]));
  }

  async pfcount(key: string): Promise<number> {
    return Number(await this.command(["PFCOUNT", key]));
  }

  async ping(): Promise<string> {
    return String(await this.command(["PING"]));
  }
}

const globalForRedis = globalThis as unknown as { redis?: RedisAdapter };

export function getRedis(): RedisAdapter {
  if (globalForRedis.redis) {
    return globalForRedis.redis;
  }

  const adapter =
    env.ENVIRONMENT === "production"
      ? new UpstashRedisAdapter(
          env.UPSTASH_REDIS_REST_URL as string,
          env.UPSTASH_REDIS_REST_TOKEN as string,
        )
      : new LocalRedisAdapter(env.REDIS_URL as string);

  globalForRedis.redis = adapter;
  return adapter;
}
