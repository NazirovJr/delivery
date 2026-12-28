import { configureReachability, subscribeOnline, subscribeReconnect } from "@dastras/core";

const mockNative = { state: {} as object, emit: (_state: object): void => undefined };

jest.mock("expo-secure-store", () => ({}));
// The real NetInfo logic over a fake native module: the bug lives in how NetInfo merges the two sources.
jest.mock("@react-native-community/netinfo", () => jest.requireActual("@react-native-community/netinfo/lib/commonjs/index"));
jest.mock("@react-native-community/netinfo/lib/commonjs/internal/nativeInterface", () => ({
  __esModule: true,
  default: {
    configure: jest.fn(),
    getCurrentState: async () => mockNative.state,
    eventEmitter: {
      addListener: (_event: string, listener: (state: object) => void) => {
        mockNative.emit = listener;
        return { remove: () => undefined };
      },
    },
  },
}));

const flush = async () => {
  for (let i = 0; i < 30; i++) await Promise.resolve();
};

// Android without access to Google: the network works, but the OS never marks it as validated.
const unvalidated = (type: string) => ({ type, isConnected: type !== "none", isInternetReachable: false, details: {} });

describe("online state where Google is blocked", () => {
  const realFetch = global.fetch;
  let probe: jest.Mock;
  let seen: boolean[];
  let reconnected: jest.Mock;
  let stop: (() => void)[];

  beforeEach(async () => {
    jest.useFakeTimers();
    probe = jest.fn(async () => ({ status: 200 }));
    global.fetch = probe as unknown as typeof fetch;
    mockNative.state = unvalidated("wifi");
    configureReachability("https://api.dastras.tj/graphql");
    seen = [];
    reconnected = jest.fn();
    stop = [subscribeOnline((online) => seen.push(online)), subscribeReconnect(reconnected)];
    await flush();
  });
  afterEach(() => {
    stop.forEach((fn) => fn());
    jest.useRealTimers();
    global.fetch = realFetch;
  });

  it("is online once our API answers", () => {
    expect(seen.at(-1)).toBe(true);
  });

  it("comes back online after a switch from wifi to cellular", async () => {
    reconnected.mockClear();
    mockNative.emit(unvalidated("cellular"));
    await flush();
    expect(seen.at(-1)).toBe(true);
    expect(reconnected).toHaveBeenCalledTimes(1);
  });

  it("stays offline after the switch while our API does not answer", async () => {
    probe.mockRejectedValue(new Error("Network request failed"));
    mockNative.emit(unvalidated("cellular"));
    await flush();
    expect(seen.at(-1)).toBe(false);
    probe.mockResolvedValue({ status: 503 });
    await jest.advanceTimersByTimeAsync(5000);
    expect(seen.at(-1)).toBe(false);
    probe.mockResolvedValue({ status: 200 });
    await jest.advanceTimersByTimeAsync(5000);
    expect(seen.at(-1)).toBe(true);
  });

  it("ignores an answer that arrives after the network is gone", async () => {
    let answer: (response: { status: number }) => void = () => undefined;
    probe.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    mockNative.emit(unvalidated("cellular"));
    answer({ status: 200 });
    seen.length = 0;
    mockNative.emit(unvalidated("none"));
    await flush();
    expect(seen.at(-1)).toBe(false);
    expect(seen).not.toContain(true);
  });

  it("tells a screen opened after the switch that we are online", async () => {
    mockNative.emit(unvalidated("cellular"));
    await flush();
    const late: boolean[] = [];
    stop.push(subscribeOnline((online) => late.push(online)));
    await flush();
    expect(late).toEqual([true]);
  });

  it("stops after unsubscribe", async () => {
    stop.forEach((fn) => fn());
    const count = seen.length;
    mockNative.emit(unvalidated("cellular"));
    await flush();
    expect(seen).toHaveLength(count);
  });
});
