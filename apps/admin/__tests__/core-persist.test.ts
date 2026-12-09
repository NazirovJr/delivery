import { createCachePersistor, startAutoSave, type PersistStorage } from "@dastras/core";

jest.mock("expo-secure-store", () => ({}));

const flush = async () => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
};

const fakeStorage = () => {
  const data = new Map<string, string>();
  const storage = {
    data,
    getItem: jest.fn(async (k: string) => data.get(k) ?? null),
    setItem: jest.fn(async (k: string, v: string) => void data.set(k, v)),
    removeItem: jest.fn(async (k: string) => void data.delete(k)),
  };
  return storage satisfies PersistStorage & { data: Map<string, string> };
};

const fakeCache = (initial: Record<string, unknown> = {}) => {
  let state = initial;
  return {
    extract: jest.fn(() => state as never),
    restore: jest.fn((next: never) => {
      state = next;
      return undefined as never;
    }),
    set: (next: Record<string, unknown>) => {
      state = next;
    },
  };
};

const KEY = "apollo-cache:test";

describe("createCachePersistor", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2026-01-01T10:00:00Z"));
  });
  afterEach(() => jest.useRealTimers());

  it("saves and restores the cache", async () => {
    const storage = fakeStorage();
    const a = fakeCache({ ROOT_QUERY: { orders: 1 } });
    await createCachePersistor(a, { storage, key: KEY }).save();
    const env = JSON.parse(storage.data.get(KEY)!);
    expect(env).toMatchObject({ v: 1, owner: "", data: { ROOT_QUERY: { orders: 1 } } });

    const b = fakeCache();
    expect(await createCachePersistor(b, { storage, key: KEY }).restore()).toBe(true);
    expect(b.restore).toHaveBeenCalledWith({ ROOT_QUERY: { orders: 1 } });
  });

  it("keeps '$&' in values intact", async () => {
    const storage = fakeStorage();
    await createCachePersistor(fakeCache({ a: { note: "$& $1 $$" } }), { storage, key: KEY }).save();
    expect(JSON.parse(storage.data.get(KEY)!).data).toEqual({ a: { note: "$& $1 $$" } });
  });

  it("drops a record of another version", async () => {
    const storage = fakeStorage();
    await createCachePersistor(fakeCache({ a: 1 }), { storage, key: KEY, version: 1 }).save();
    const b = fakeCache();
    expect(await createCachePersistor(b, { storage, key: KEY, version: 2 }).restore()).toBe(false);
    expect(b.restore).not.toHaveBeenCalled();
    expect(storage.data.has(KEY)).toBe(false);
  });

  it("drops a record older than the max age", async () => {
    const storage = fakeStorage();
    await createCachePersistor(fakeCache({ a: 1 }), { storage, key: KEY }).save();
    jest.setSystemTime(new Date("2026-01-01T22:00:01Z"));
    const b = fakeCache();
    expect(await createCachePersistor(b, { storage, key: KEY }).restore()).toBe(false);
    expect(storage.data.has(KEY)).toBe(false);
  });

  it("restores a record just inside the max age", async () => {
    const storage = fakeStorage();
    await createCachePersistor(fakeCache({ a: 1 }), { storage, key: KEY }).save();
    jest.setSystemTime(new Date("2026-01-01T21:59:00Z"));
    expect(await createCachePersistor(fakeCache(), { storage, key: KEY }).restore()).toBe(true);
  });

  it("drops a record of another owner", async () => {
    const storage = fakeStorage();
    await createCachePersistor(fakeCache({ a: 1 }), { storage, key: KEY, owner: "u1" }).save();
    const b = fakeCache();
    expect(await createCachePersistor(b, { storage, key: KEY, owner: "u2" }).restore()).toBe(false);
    expect(storage.data.has(KEY)).toBe(false);
  });

  it("drops a record that is not JSON", async () => {
    const storage = fakeStorage();
    storage.data.set(KEY, "{oops");
    const b = fakeCache();
    expect(await createCachePersistor(b, { storage, key: KEY }).restore()).toBe(false);
    expect(b.restore).not.toHaveBeenCalled();
    expect(storage.data.has(KEY)).toBe(false);
  });

  it("does not save an oversized cache and removes the old record", async () => {
    const storage = fakeStorage();
    const cache = fakeCache({ a: 1 });
    const p = createCachePersistor(cache, { storage, key: KEY, maxBytes: 200 });
    await p.save();
    expect(storage.data.has(KEY)).toBe(true);
    cache.set({ big: "x".repeat(500) });
    await p.save();
    expect(storage.data.has(KEY)).toBe(false);
  });

  it("survives storage errors", async () => {
    const storage = fakeStorage();
    storage.setItem.mockRejectedValue(new Error("full"));
    storage.getItem.mockRejectedValue(new Error("io"));
    storage.removeItem.mockRejectedValue(new Error("io"));
    const p = createCachePersistor(fakeCache({ a: 1 }), { storage, key: KEY });
    await expect(p.save()).resolves.toBeUndefined();
    await expect(p.restore()).resolves.toBe(false);
    await expect(p.clear()).resolves.toBeUndefined();
  });

  it("goes on without the cache when the disk is too slow, and ignores the late answer", async () => {
    const storage = fakeStorage();
    let release: (v: string) => void = () => {};
    storage.getItem.mockImplementation(() => new Promise((r) => (release = r)));
    const cache = fakeCache();
    const p = createCachePersistor(cache, { storage, key: KEY, restoreTimeoutMs: 1000 });
    const result = p.restore();
    jest.advanceTimersByTime(1000);
    expect(await result).toBe(false);
    release(JSON.stringify({ v: 1, savedAt: Date.now(), owner: "", data: { a: 1 } }));
    await flush();
    expect(cache.restore).not.toHaveBeenCalled();
  });

  it("clear forgets the record", async () => {
    const storage = fakeStorage();
    const p = createCachePersistor(fakeCache({ a: 1 }), { storage, key: KEY });
    await p.save();
    await p.clear();
    expect(storage.data.has(KEY)).toBe(false);
    await p.save();
    expect(storage.data.has(KEY)).toBe(true);
  });

  it("does not write when nothing changed", async () => {
    const storage = fakeStorage();
    const cache = fakeCache({ a: 1 });
    const p = createCachePersistor(cache, { storage, key: KEY });
    await p.save();
    await p.save();
    expect(storage.setItem).toHaveBeenCalledTimes(1);
    cache.set({ a: 2 });
    await p.save();
    expect(storage.setItem).toHaveBeenCalledTimes(2);
  });

  it("does not rewrite right after a restore", async () => {
    const storage = fakeStorage();
    await createCachePersistor(fakeCache({ a: 1 }), { storage, key: KEY }).save();
    storage.setItem.mockClear();
    const cache = fakeCache();
    const p = createCachePersistor(cache, { storage, key: KEY });
    await p.restore();
    await p.save();
    expect(storage.setItem).not.toHaveBeenCalled();
  });
});

describe("startAutoSave", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it("saves on a timer and when the app leaves the foreground, until stopped", () => {
    const persistor = { restore: jest.fn(), save: jest.fn(), clear: jest.fn() };
    let emit: (s: string) => void = () => {};
    const unsubscribe = jest.fn();
    const stop = startAutoSave(persistor as never, {
      subscribeAppState: (l) => {
        emit = l;
        return unsubscribe;
      },
      intervalMs: 60_000,
    });
    jest.advanceTimersByTime(60_000);
    expect(persistor.save).toHaveBeenCalledTimes(1);
    emit("active");
    expect(persistor.save).toHaveBeenCalledTimes(1);
    emit("background");
    emit("inactive");
    expect(persistor.save).toHaveBeenCalledTimes(3);
    stop();
    jest.advanceTimersByTime(120_000);
    expect(persistor.save).toHaveBeenCalledTimes(3);
    expect(unsubscribe).toHaveBeenCalled();
  });
});
