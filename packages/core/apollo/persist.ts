import type { ApolloCache, NormalizedCacheObject } from "@apollo/client";

import { logger } from "../logger";

// Same shape as AsyncStorage, so the app passes it in as is and this module stays free of native imports.
export interface PersistStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<unknown>;
  removeItem(key: string): Promise<unknown>;
}

export interface PersistOptions {
  storage: PersistStorage;
  // Unique per app: apps on one phone must not read each other's cache.
  key: string;
  // Bump when the cache shape changes incompatibly; older records are dropped.
  version?: number | string;
  maxAgeMs?: number;
  // Who the cache belongs to. A record saved for someone else is dropped.
  owner?: string;
  // Android's AsyncStorage rejects strings near 2 MB.
  maxBytes?: number;
  // Smaller copies of an oversized cache, tried in order until one fits (see shrink.ts).
  shrink?: (data: NormalizedCacheObject) => Iterable<NormalizedCacheObject>;
  // How long a start may wait for the disk before it goes on with an empty cache.
  restoreTimeoutMs?: number;
  now?: () => number;
}

export interface CachePersistor {
  // Resolves true when a record was put into the cache; never rejects.
  restore(): Promise<boolean>;
  // Writes the cache if it changed since the last write; never rejects.
  save(): Promise<void>;
  // Forgets the record (logout) and the "last written" memory.
  clear(): Promise<void>;
}

interface Envelope {
  v: number | string;
  savedAt: number;
  owner: string;
  data: NormalizedCacheObject;
}

export const PERSIST_MAX_AGE_MS = 12 * 60 * 60 * 1000;
// Counted in characters; Cyrillic takes two bytes each, so this stays under the limit either way.
export const PERSIST_MAX_BYTES = 1_000_000;
export const PERSIST_RESTORE_TIMEOUT_MS = 1000;
export const PERSIST_SAVE_INTERVAL_MS = 60_000;

export const createCachePersistor = (
  cache: Pick<ApolloCache<NormalizedCacheObject>, "extract" | "restore">,
  options: PersistOptions,
): CachePersistor => {
  const { storage, key, owner = "" } = options;
  const version = options.version ?? 1;
  const maxAgeMs = options.maxAgeMs ?? PERSIST_MAX_AGE_MS;
  const maxBytes = options.maxBytes ?? PERSIST_MAX_BYTES;
  const timeoutMs = options.restoreTimeoutMs ?? PERSIST_RESTORE_TIMEOUT_MS;
  const now = options.now ?? Date.now;
  let lastData: string | null = null;
  // Set when the disk was too slow: a late answer must not overwrite what the app has loaded since.
  let abandoned = false;

  const remove = async () => {
    try {
      await storage.removeItem(key);
    } catch (error) {
      logger.warn("Failed to remove the persisted cache", error);
    }
  };

  const parse = (raw: string): Envelope | null => {
    try {
      const env = JSON.parse(raw) as Envelope;
      return env && typeof env === "object" && env.data && typeof env.data === "object" ? env : null;
    } catch {
      return null;
    }
  };

  const read = async () => {
    const raw = await storage.getItem(key);
    if (raw === null) return false;
    const env = parse(raw);
    if (!env || env.v !== version || env.owner !== owner || !(now() - env.savedAt <= maxAgeMs)) {
      await remove();
      return false;
    }
    if (abandoned) return false;
    cache.restore(env.data);
    lastData = JSON.stringify(env.data);
    return true;
  };

  return {
    async restore() {
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        const timeout = new Promise<false>((resolve) => {
          timer = setTimeout(() => {
            abandoned = true;
            logger.warn("Persisted cache restore timed out");
            resolve(false);
          }, timeoutMs);
        });
        return await Promise.race([read(), timeout]);
      } catch (error) {
        logger.warn("Failed to restore the persisted cache", error);
        await remove();
        return false;
      } finally {
        clearTimeout(timer);
      }
    },

    async save() {
      try {
        const extracted = cache.extract();
        const data = JSON.stringify(extracted);
        if (data === lastData) return;
        // The data string is spliced in as is, so it is serialized once.
        const wrap = (json: string) =>
          JSON.stringify({ v: version, savedAt: now(), owner, data: "@@" }).replace('"@@"', () => json);
        let raw = wrap(data);
        if (raw.length > maxBytes && options.shrink) {
          for (const smaller of options.shrink(extracted)) {
            raw = wrap(JSON.stringify(smaller));
            if (raw.length <= maxBytes) break;
          }
        }
        if (raw.length > maxBytes) {
          lastData = null;
          logger.warn(`Cache is too large to persist (${raw.length} chars)`);
          await remove();
          return;
        }
        await storage.setItem(key, raw);
        lastData = data;
      } catch (error) {
        logger.warn("Failed to persist the cache", error);
      }
    },

    async clear() {
      lastData = null;
      await remove();
    },
  };
};

export interface AutoSaveOptions {
  // Calls back with the app state ("active" | "background" | "inactive"); returns an unsubscribe.
  subscribeAppState: (listener: (state: string) => void) => () => void;
  intervalMs?: number;
}

// Saves when the app leaves the foreground and periodically while it is in it.
export const startAutoSave = (persistor: CachePersistor, options: AutoSaveOptions): (() => void) => {
  const timer = setInterval(() => void persistor.save(), options.intervalMs ?? PERSIST_SAVE_INTERVAL_MS);
  const unsubscribe = options.subscribeAppState((state) => {
    if (state === "background" || state === "inactive") void persistor.save();
  });
  return () => {
    clearInterval(timer);
    unsubscribe();
  };
};
