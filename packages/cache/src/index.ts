/**
 * @agenix/cache — Redis caching via ioredis. **Redis NOT mandatory** for SQLite dev; `MemoryCache` fallback.
 * No reimplemented Redis client. No hidden global mutable state.
 */

import { Redis, type RedisOptions } from "ioredis";

export interface Cache {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, ttlSeconds?: number): Promise<void>;
  del(key: string): Promise<void>;
  has(key: string): Promise<boolean>;
  close(): Promise<void>;
}

/** Redis cache (official ioredis). */
export class RedisCache implements Cache {
  readonly #redis: Redis;
  constructor(
    urlOrOptions: string | RedisOptions = process.env["REDIS_URL"] ?? "redis://localhost:6379",
  ) {
    this.#redis =
      typeof urlOrOptions === "string"
        ? new Redis(urlOrOptions)
        : new Redis(urlOrOptions as unknown as string);
  }
  async get(key: string): Promise<string | null> {
    return this.#redis.get(key);
  }
  async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    if (ttlSeconds)
      await (
        this.#redis.set as (k: string, v: string, mode: string, seconds: number) => Promise<unknown>
      )(key, value, "EX", ttlSeconds);
    else await (this.#redis.set as (k: string, v: string) => Promise<unknown>)(key, value);
  }
  async del(key: string): Promise<void> {
    await this.#redis.del(key);
  }
  async has(key: string): Promise<boolean> {
    return (await (this.#redis.exists as (k: string) => Promise<number>)(key)) === 1;
  }
  async close(): Promise<void> {
    await this.#redis.quit();
  }
  /** Underlying ioredis (native, injectable). */
  get client(): Redis {
    return this.#redis;
  }
  async healthCheck(): Promise<boolean> {
    try {
      await this.#redis.ping();
      return true;
    } catch {
      return false;
    }
  }
}

/** In-memory cache for local/SQLite dev (no Redis required). */
export class MemoryCache implements Cache {
  readonly #store = new Map<string, { value: string; expiresAt?: number }>();
  get(key: string): Promise<string | null> {
    const e = this.#store.get(key);
    if (!e) return Promise.resolve(null);
    if (e.expiresAt && e.expiresAt < Date.now()) {
      this.#store.delete(key);
      return Promise.resolve(null);
    }
    return Promise.resolve(e.value);
  }
  set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    this.#store.set(key, {
      value,
      ...(ttlSeconds ? { expiresAt: Date.now() + ttlSeconds * 1000 } : {}),
    });
    return Promise.resolve();
  }
  del(key: string): Promise<void> {
    this.#store.delete(key);
    return Promise.resolve();
  }
  async has(key: string): Promise<boolean> {
    return (await this.get(key)) !== null;
  }
  close(): Promise<void> {
    this.#store.clear();
    return Promise.resolve();
  }
}

/** Cache-aside helper. */
export async function cached<T>(
  cache: Cache,
  key: string,
  ttlSeconds: number,
  fn: () => Promise<T>,
): Promise<T> {
  const hit = await cache.get(key);
  if (hit !== null) return JSON.parse(hit) as T;
  const value = await fn();
  await cache.set(key, JSON.stringify(value), ttlSeconds);
  return value;
}

export { Redis };
