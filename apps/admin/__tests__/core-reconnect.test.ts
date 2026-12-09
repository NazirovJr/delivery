import { createReconnectRefetcher, RECONNECT_REFETCH_DELAY_MS } from "@dastras/core";

jest.mock("expo-secure-store", () => ({}));

const flush = async () => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
};

describe("createReconnectRefetcher", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  const make = (refetch: () => Promise<unknown> = async () => undefined) => {
    const fn = jest.fn(refetch);
    return { fn, r: createReconnectRefetcher(fn) };
  };

  it("does not refetch on the first connect", async () => {
    const { fn, r } = make();
    r.onConnected();
    jest.advanceTimersByTime(RECONNECT_REFETCH_DELAY_MS * 2);
    await flush();
    expect(fn).not.toHaveBeenCalled();
  });

  it("refetches once after a reconnect", async () => {
    const { fn, r } = make();
    r.onConnected();
    r.onClosed();
    r.onConnected();
    jest.advanceTimersByTime(RECONNECT_REFETCH_DELAY_MS);
    await flush();
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("collapses a series of reconnects into one refetch", async () => {
    const { fn, r } = make();
    r.onConnected();
    for (let i = 0; i < 4; i++) {
      r.onClosed();
      r.onConnected();
      jest.advanceTimersByTime(RECONNECT_REFETCH_DELAY_MS / 4);
    }
    jest.advanceTimersByTime(RECONNECT_REFETCH_DELAY_MS);
    await flush();
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("does not start a second refetch while one is in flight", async () => {
    let finish: () => void = () => undefined;
    const { fn, r } = make(() => new Promise<void>((resolve) => (finish = resolve)));
    r.onConnected();
    r.onClosed();
    r.onConnected();
    jest.advanceTimersByTime(RECONNECT_REFETCH_DELAY_MS);
    r.onClosed();
    r.onConnected();
    jest.advanceTimersByTime(RECONNECT_REFETCH_DELAY_MS);
    await flush();
    expect(fn).toHaveBeenCalledTimes(1);
    finish();
    await flush();
    r.onClosed();
    r.onConnected();
    jest.advanceTimersByTime(RECONNECT_REFETCH_DELAY_MS);
    await flush();
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("skips the reconnect we started ourselves, but not the next network one", async () => {
    const { fn, r } = make();
    r.onConnected();
    r.markSelfInitiated();
    r.onClosed();
    r.onConnected();
    jest.advanceTimersByTime(RECONNECT_REFETCH_DELAY_MS);
    await flush();
    expect(fn).not.toHaveBeenCalled();
    r.onClosed();
    r.onConnected();
    jest.advanceTimersByTime(RECONNECT_REFETCH_DELAY_MS);
    await flush();
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("ignores markSelfInitiated when no socket is open", async () => {
    const { fn, r } = make();
    r.onConnected();
    r.onClosed();
    r.markSelfInitiated();
    r.onConnected();
    jest.advanceTimersByTime(RECONNECT_REFETCH_DELAY_MS);
    await flush();
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("logs a failed refetch instead of rejecting", async () => {
    const sink = jest.spyOn(console, "warn").mockImplementation(() => undefined);
    const { r } = make(async () => {
      throw new Error("offline");
    });
    r.onConnected();
    r.onClosed();
    r.onConnected();
    jest.advanceTimersByTime(RECONNECT_REFETCH_DELAY_MS);
    await flush();
    expect(sink).toHaveBeenCalledWith(expect.stringContaining("reconnect failed: offline"));
    sink.mockRestore();
  });

  it("dispose cancels a pending refetch", async () => {
    const { fn, r } = make();
    r.onConnected();
    r.onClosed();
    r.onConnected();
    r.dispose();
    jest.advanceTimersByTime(RECONNECT_REFETCH_DELAY_MS * 2);
    await flush();
    expect(fn).not.toHaveBeenCalled();
  });
});
