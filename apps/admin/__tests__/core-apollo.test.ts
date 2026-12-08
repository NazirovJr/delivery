import { gql, InMemoryCache } from "@apollo/client";
import { createApolloClient, createSecureTokenStorage, getJwtExpiryTime, TokenStorage } from "@dastras/core";

// Jest runs the real client against a fake fetch; the websocket stays lazy and is never opened.
jest.mock("expo-secure-store", () => ({}));

const QUERY = gql`
  query Me {
    me {
      id
    }
  }
`;
const MUTATION = gql`
  mutation Save {
    save {
      id
    }
  }
`;

const unauthenticated = () => ({ errors: [{ message: "no", extensions: { code: "UNAUTHENTICATED" } }], data: null });

const memoryTokens = (access: string | null, refresh: string | null) => {
  let a = access;
  let r = refresh;
  const storage: TokenStorage = {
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
  return storage;
};

type Call = { operationName: string; auth: string; variables: Record<string, unknown> };

// `handler` answers each request; refresh requests are recorded like any other.
const setup = (
  tokens: TokenStorage,
  handler: (call: Call, calls: Call[]) => unknown | Promise<unknown>,
  extra: Partial<Parameters<typeof createApolloClient>[0]> = {},
) => {
  const calls: Call[] = [];
  const onSessionExpired = jest.fn();
  const fetchMock = jest.fn(async (_url: unknown, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body));
    const call: Call = {
      operationName: body.operationName,
      auth: String((init?.headers as Record<string, string>).authorization ?? ""),
      variables: body.variables,
    };
    calls.push(call);
    const payload = await handler(call, calls);
    return { ok: true, status: 200, text: async () => JSON.stringify(payload), json: async () => payload } as Response;
  });
  const runtime = createApolloClient({
    httpUri: "http://x/graphql",
    wsUri: "ws://x/graphql",
    tokens,
    getLanguage: () => "ru",
    onSessionExpired,
    cache: new InMemoryCache(),
    fetch: fetchMock as unknown as typeof fetch,
    ...extra,
  });
  return { runtime, calls, onSessionExpired, fetchMock };
};

const refreshOk = { data: { refreshToken: { userId: "1", token: "new", refreshToken: "r2", tokenExpiration: 1, refreshTokenExpiration: 2 } } };

describe("session refresh", () => {
  it("two parallel rejections cause one exchange and both operations are retried once", async () => {
    const { runtime, calls } = setup(memoryTokens("old", "r1"), async (call) => {
      if (call.operationName === "RefreshToken") {
        await new Promise((r) => setTimeout(r, 20));
        return refreshOk;
      }
      return call.auth === "Bearer new" ? { data: { me: { id: "1", __typename: "Me" }, save: { id: "1", __typename: "Me" } } } : unauthenticated();
    });
    const [a, b] = await Promise.all([
      runtime.client.query({ query: QUERY, fetchPolicy: "network-only" }),
      runtime.client.mutate({ mutation: MUTATION }),
    ]);
    expect(a.data.me.id).toBe("1");
    expect(b.data?.save.id).toBe("1");
    expect(calls.filter((c) => c.operationName === "RefreshToken")).toHaveLength(1);
    expect(calls.filter((c) => c.operationName === "RefreshToken")[0].variables).toEqual({ token: "r1" });
    // Each operation: the rejected try and exactly one retry.
    expect(calls.filter((c) => c.operationName === "Me")).toHaveLength(2);
    expect(calls.filter((c) => c.operationName === "Save")).toHaveLength(2);
    expect(await runtime.session.tokens.getRefreshToken()).toBe("r2");
  });

  it("retries an operation only once when the new token is rejected too, then ends the session", async () => {
    const { runtime, calls, onSessionExpired } = setup(memoryTokens("old", "r1"), (call) =>
      call.operationName === "RefreshToken" ? refreshOk : unauthenticated(),
    );
    await runtime.client.query({ query: QUERY, fetchPolicy: "network-only", errorPolicy: "all" });
    expect(calls.filter((c) => c.operationName === "Me")).toHaveLength(2);
    expect(onSessionExpired).toHaveBeenCalledTimes(1);
  });

  it("calls onSessionExpired and clears the tokens when the refresh is refused", async () => {
    const tokens = memoryTokens("old", "r1");
    const { runtime, onSessionExpired } = setup(tokens, (call) => (call.operationName === "RefreshToken" ? unauthenticated() : unauthenticated()));
    await runtime.client.query({ query: QUERY, fetchPolicy: "network-only", errorPolicy: "all" });
    expect(onSessionExpired).toHaveBeenCalledTimes(1);
    expect(await tokens.getAccessToken()).toBeNull();
    expect(await tokens.getRefreshToken()).toBeNull();
  });

  it("keeps the session when the refresh endpoint is unreachable", async () => {
    const tokens = memoryTokens("old", "r1");
    const { runtime, onSessionExpired } = setup(tokens, (call) => {
      if (call.operationName === "RefreshToken") throw new Error("offline");
      return unauthenticated();
    });
    await runtime.client.query({ query: QUERY, fetchPolicy: "network-only", errorPolicy: "all" });
    expect(onSessionExpired).not.toHaveBeenCalled();
    expect(await tokens.getRefreshToken()).toBe("r1");
  });

  it("refreshes before the request when the access token is about to expire", async () => {
    const soon = `h.${Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 10 })).toString("base64url")}.s`;
    const { runtime, calls } = setup(memoryTokens(soon, "r1"), (call) =>
      call.operationName === "RefreshToken" ? refreshOk : { data: { me: { id: "1", __typename: "Me" } } },
    );
    await runtime.client.query({ query: QUERY, fetchPolicy: "network-only" });
    expect(calls.map((c) => c.operationName)).toEqual(["RefreshToken", "Me"]);
    expect(calls[1].auth).toBe("Bearer new");
  });

  it("logout revokes the refresh token and forgets both", async () => {
    const tokens = memoryTokens("old", "r1");
    const { runtime, calls } = setup(tokens, () => ({ data: { revokeRefreshToken: true } }));
    await runtime.session.logout();
    expect(calls).toEqual([expect.objectContaining({ operationName: "RevokeRefreshToken", variables: { token: "r1" } })]);
    expect(await tokens.getAccessToken()).toBeNull();
  });
});

describe("retry and timeout", () => {
  it("retries a failing query but never a mutation", async () => {
    jest.useFakeTimers({ doNotFake: ["nextTick", "queueMicrotask"] });
    try {
      const { runtime, calls } = setup(memoryTokens(null, null), () => {
        throw new Error("Network request failed");
      });
      const q = runtime.client.query({ query: QUERY, fetchPolicy: "network-only", errorPolicy: "all" }).catch(() => null);
      await jest.advanceTimersByTimeAsync(10_000);
      await q;
      expect(calls.filter((c) => c.operationName === "Me")).toHaveLength(3);

      const m = runtime.client.mutate({ mutation: MUTATION }).catch(() => null);
      await jest.advanceTimersByTimeAsync(10_000);
      await m;
      expect(calls.filter((c) => c.operationName === "Save")).toHaveLength(1);
    } finally {
      jest.useRealTimers();
    }
  });

  it("aborts a request that outlives its timeout", async () => {
    const { runtime, fetchMock } = setup(memoryTokens(null, null), () => ({ data: {} }), { queryTimeoutMs: 30 });
    fetchMock.mockImplementation(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(Object.assign(new Error("aborted"), { name: "AbortError" })));
        }) as never,
    );
    // Retries are bounded as well: 3 attempts of 30 ms plus backoff.
    await expect(runtime.client.query({ query: QUERY, fetchPolicy: "network-only" })).rejects.toThrow();
    expect(fetchMock.mock.calls.length).toBeGreaterThanOrEqual(1);
    expect((fetchMock.mock.calls[0][1] as RequestInit).signal).toBeDefined();
  });
});

describe("token storage", () => {
  it("drops a stale refresh token when a login brings none", async () => {
    const store = new Map<string, string>([["r", "stale"]]);
    const tokens = createSecureTokenStorage({
      accessKey: "a",
      refreshKey: "r",
      store: {
        get: async (k) => store.get(k) ?? null,
        set: async (k, v) => void store.set(k, v),
        remove: async (k) => void store.delete(k),
      },
    });
    await tokens.save({ accessToken: "t" });
    expect(await tokens.getRefreshToken()).toBeNull();
    expect(await tokens.getAccessToken()).toBe("t");
  });
});

describe("getJwtExpiryTime", () => {
  it("returns exp in ms, or null for an unreadable token", () => {
    const jwt = `h.${Buffer.from(JSON.stringify({ exp: 1_800_000_000 })).toString("base64url")}.s`;
    expect(getJwtExpiryTime(jwt)).toBe(1_800_000_000_000);
    expect(getJwtExpiryTime("garbage")).toBeNull();
    expect(getJwtExpiryTime(null)).toBeNull();
  });
});
