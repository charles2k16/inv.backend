import Redis from 'ioredis';
import { env } from './env.js';

/**
 * Minimal key/value surface used by auth + admin (OTP, revoked refresh,
 * admin refresh tokens). Real Redis when REDIS_URL is set; otherwise an
 * in-process Map so we can deploy without Redis for now.
 */
export type KvClient = {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, mode?: 'EX', ttlSeconds?: number): Promise<'OK' | null>;
  del(...keys: string[]): Promise<number>;
};

function createMemoryKv(): KvClient {
  const store = new Map<string, { value: string; expiresAt?: number }>();

  function read(key: string): string | null {
    const entry = store.get(key);
    if (!entry) return null;
    if (entry.expiresAt != null && Date.now() >= entry.expiresAt) {
      store.delete(key);
      return null;
    }
    return entry.value;
  }

  return {
    async get(key) {
      return read(key);
    },
    async set(key, value, mode, ttlSeconds) {
      const expiresAt =
        mode === 'EX' && typeof ttlSeconds === 'number' ? Date.now() + ttlSeconds * 1000 : undefined;
      store.set(key, { value, expiresAt });
      return 'OK';
    },
    async del(...keys) {
      let n = 0;
      for (const key of keys) {
        if (store.delete(key)) n += 1;
      }
      return n;
    },
  };
}

function createRedisKv(url: string): KvClient {
  const client = new Redis(url);
  return {
    get: (key) => client.get(key),
    set: (key, value, mode, ttlSeconds) => {
      if (mode === 'EX' && typeof ttlSeconds === 'number') {
        return client.set(key, value, 'EX', ttlSeconds);
      }
      return client.set(key, value);
    },
    del: (...keys) => client.del(...keys),
  };
}

export const redis: KvClient = env.REDIS_URL
  ? createRedisKv(env.REDIS_URL)
  : (() => {
      console.warn('[redis] REDIS_URL not set — using in-memory store (OTP/logout cache reset on restart)');
      return createMemoryKv();
    })();
