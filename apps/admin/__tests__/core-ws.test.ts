import { gql, InMemoryCache } from "@apollo/client";
import { createApolloClient, TokenStorage, wsBackoffMs } from "@dastras/core";

jest.mock("expo-secure-store", () => ({}));

const SUB = gql`
  subscription OnMe {
    me {
      id
    }
  }
`;

type Msg = { type: string; id?: string; payload?: Record<string, unknown> };

// A websocket that talks graphql-transport-ws like the server: acks connection_init, records everything else.
class FakeWS {
  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSING = 2;
  static CLOSED = 3;
  static instances: FakeWS[] = [];
  readyState = 0;
  sent: Msg[] = [];
  closedWith: number | undefined;
  onopen: ((e: unknown) => void) | null = null;
  onclose: ((e: unknown) => void) | null = null;
  onerror: ((e: unknown) => void) | null = null;
  onmessage: ((e: { data: string }) => void) | null = null;
  constructor(
    public url: string,
    public protocol: string,
  ) {
    FakeWS.instances.push(this);
    setTimeout(() => {
      this.readyState = 1;
      this.onopen?.({});
    }, 0);
  }
  send(data: string) {
    const msg = JSON.parse(data) as Msg;
    this.sent.push(msg);
    if (msg.type === "connection_init") setTimeout(() => this.serve({ type: "connection_ack" }), 0);
  }
  serve(msg: Msg) {
    this.onmessage?.({ data: JSON.stringify(msg) });
  }
  close(code = 1000, reason = "") {
    if (this.readyState === 3) return;
    this.closedWith = code;
    this.readyState = 3;
    setTimeout(() => this.onclose?.({ code, reason, wasClean: true }), 0);
  }
  get auth() {
    return String(this.sent.find((m) => m.type === "connection_init")?.payload?.authorization ?? "");
  }
  get subscribeId() {
    return this.sent.find((m) => m.type === "subscribe")?.id;
  }
}

const until = async (cond: () => unknown, timeoutMs = 4000) => {
  const end = Date.now() + timeoutMs;
  while (!cond()) {
    if (Date.now() > end) throw new Error("condition not reached");
    await new Promise((r) => setTimeout(r, 10));
  }
};

const memoryTokens = (access: string | null, refresh: string | null): TokenStorage => {
  let a = access;
  let r = refresh;
  return {
    getAccessToken: async () => a,
    getRefreshToken: async () => r,
    save: async (pair) => {
      a = pair.accessToken;
      r = pair.refreshToken ?? null;
    },
    clear: async () => {
      a = null;
      r = null;
    },
  };
};

const refreshOk = { data: { refreshToken: { userId: "1", token: "new", refreshToken: "r2", tokenExpiration: 1, refreshTokenExpiration: 2 } } };

const setup = () => {
  const fetchMock = jest.fn(async () => ({ ok: true, status: 200, text: async () => JSON.stringify(refreshOk), json: async () => refreshOk }) as Response);
  const runtime = createApolloClient({
    httpUri: "http://x/graphql",
    wsUri: "ws://x/graphql",
    tokens: memoryTokens("old", "r1"),
    getLanguage: () => "ru",
    onSessionExpired: jest.fn(),
    cache: new InMemoryCache(),
    fetch: fetchMock as unknown as typeof fetch,
    WebSocketImpl: FakeWS,
  });
  const events: unknown[] = [];
  const errors: unknown[] = [];
  const sub = runtime.client.subscribe({ query: SUB }).subscribe({ next: (r) => events.push(r.data), error: (e) => errors.push(e) });
  return { runtime, fetchMock, events, errors, sub };
};

const event = (id: string | undefined, userId: string) => ({ id, type: "next", payload: { data: { me: { id: userId, __typename: "Me" } } } });

beforeEach(() => {
  FakeWS.instances = [];
});

describe("websocket link", () => {
  it("opens graphql-transport-ws lazily with the token in connection_init", async () => {
    const { runtime } = setup();
    await until(() => FakeWS.instances[0]?.subscribeId);
    const socket = FakeWS.instances[0];
    expect(socket.protocol).toBe("graphql-transport-ws");
    expect(socket.auth).toBe("Bearer old");
    expect(socket.sent.find((m) => m.type === "connection_init")?.payload).toMatchObject({ "accept-language": "ru" });
    runtime.dispose();
  });

  it("reconnects with the new token after a refresh and the subscription resumes", async () => {
    const { runtime, events, errors } = setup();
    await until(() => FakeWS.instances[0]?.subscribeId);
    const first = FakeWS.instances[0];
    first.serve(event(first.subscribeId, "1"));
    await until(() => events.length === 1);

    expect(await runtime.session.refresh("old")).toBe("ok");
    await until(() => FakeWS.instances[1]?.subscribeId);
    const second = FakeWS.instances[1];
    expect(first.closedWith).toBe(4499);
    expect(second.auth).toBe("Bearer new");
    expect(second.subscribeId).toBe(first.subscribeId);
    second.serve(event(second.subscribeId, "2"));
    await until(() => events.length === 2);
    expect(errors).toEqual([]);
    runtime.dispose();
  });

  it("UNAUTHENTICATED from the server refreshes the token and resubscribes on a new socket", async () => {
    const { runtime, fetchMock, events, errors } = setup();
    await until(() => FakeWS.instances[0]?.subscribeId);
    const first = FakeWS.instances[0];
    first.serve({
      id: first.subscribeId,
      type: "next",
      payload: { data: null, errors: [{ message: "Session expired", extensions: { code: "UNAUTHENTICATED" } }] },
    });
    first.serve({ id: first.subscribeId, type: "complete" });

    await until(() => FakeWS.instances[1]?.subscribeId);
    const second = FakeWS.instances[1];
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(second.auth).toBe("Bearer new");
    second.serve(event(second.subscribeId, "3"));
    await until(() => events.length === 1);
    expect(events[0]).toEqual({ me: { id: "3", __typename: "Me" } });
    expect(errors).toEqual([]);
    runtime.dispose();
  });

  it("a server refusal (4403) refreshes before the next attempt instead of looping on the same token", async () => {
    const { runtime, fetchMock } = setup();
    await until(() => FakeWS.instances[0]?.subscribeId);
    FakeWS.instances[0].onclose?.({ code: 4403, reason: "Forbidden", wasClean: true });
    await until(() => FakeWS.instances[1]?.subscribeId);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(FakeWS.instances[1].auth).toBe("Bearer new");
    runtime.dispose();
  });

  it("dispose closes the socket and does not reconnect", async () => {
    const { runtime, errors } = setup();
    await until(() => FakeWS.instances[0]?.subscribeId);
    runtime.dispose();
    await until(() => FakeWS.instances[0].closedWith === 1000);
    await new Promise((r) => setTimeout(r, 700));
    expect(FakeWS.instances).toHaveLength(1);
    expect(errors).toEqual([]);
  });

  it("closeSocket ends subscriptions quietly and the next subscription opens a fresh socket", async () => {
    const { runtime, errors, sub } = setup();
    await until(() => FakeWS.instances[0]?.subscribeId);
    runtime.closeSocket();
    await until(() => FakeWS.instances[0].closedWith === 4499);
    await new Promise((r) => setTimeout(r, 700));
    expect(FakeWS.instances).toHaveLength(1);
    expect(errors).toEqual([]);
    sub.unsubscribe();
    runtime.client.subscribe({ query: SUB }).subscribe({});
    await until(() => FakeWS.instances[1]?.subscribeId);
    runtime.dispose();
  });
});

describe("refetch after reconnect", () => {
  const setupWith = (onReconnected: () => void) => {
    const runtime = createApolloClient({
      httpUri: "http://x/graphql",
      wsUri: "ws://x/graphql",
      tokens: memoryTokens("old", "r1"),
      getLanguage: () => "ru",
      onSessionExpired: jest.fn(),
      cache: new InMemoryCache(),
      fetch: (async () => ({ ok: true, status: 200, text: async () => JSON.stringify(refreshOk), json: async () => refreshOk })) as unknown as typeof fetch,
      WebSocketImpl: FakeWS,
      onReconnected,
    });
    runtime.client.subscribe({ query: SUB }).subscribe({});
    return runtime;
  };
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

  it("a network drop refetches once; the first connect and a token-rotation reconnect do not", async () => {
    const onReconnected = jest.fn();
    const runtime = setupWith(onReconnected);
    await until(() => FakeWS.instances[0]?.subscribeId);
    await wait(1200);
    expect(onReconnected).not.toHaveBeenCalled();

    expect(await runtime.session.refresh("old")).toBe("ok");
    await until(() => FakeWS.instances[1]?.subscribeId);
    await wait(1200);
    expect(onReconnected).not.toHaveBeenCalled();

    FakeWS.instances[1].onclose?.({ code: 1006, reason: "", wasClean: false });
    await until(() => FakeWS.instances[2]?.subscribeId);
    await until(() => onReconnected.mock.calls.length === 1, 3000);
    await wait(1200);
    expect(onReconnected).toHaveBeenCalledTimes(1);
    runtime.dispose();
  }, 15_000);
});

describe("backoff", () => {
  it("grows exponentially, is capped at 30 s and keeps jitter", () => {
    expect(wsBackoffMs(0, () => 1)).toBe(500);
    expect(wsBackoffMs(0, () => 0)).toBe(250);
    expect(wsBackoffMs(3, () => 1)).toBe(4000);
    expect(wsBackoffMs(50, () => 1)).toBe(30_000);
    expect(wsBackoffMs(50, () => 0)).toBe(15_000);
  });
});
