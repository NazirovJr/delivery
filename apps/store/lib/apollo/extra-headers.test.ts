const captured: { options?: any } = {};

jest.mock("@dastras/core", () => ({
  createApolloClient: (options: any) => {
    captured.options = options;
    return { client: {} };
  },
  createSecureTokenStorage: jest.fn(),
}));
jest.mock("expo-router", () => ({ router: { replace: jest.fn() } }));
jest.mock("@react-native-async-storage/async-storage", () => ({}));
jest.mock("../services/public-access-token.service", () => ({
  __esModule: true,
  STORE_PUBLIC_ACCESS_USER_AGENT: "store-agent",
  default: { getToken: jest.fn(async () => "public-token"), getNonce: jest.fn(() => "nonce-1") },
}));
jest.mock("../services", () => ({ removeItem: jest.fn() }));

import PublicAccessTokenService from "../services/public-access-token.service";
import setupApollo from "./index";

const operation = (headers: Record<string, string> = {}) => ({ getContext: () => ({ headers }) });

describe("store extraHeaders", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    setupApollo({
      environment: { GRAPHQL_URL: "http://x/graphql", WS_GRAPHQL_URL: "ws://x/graphql", PUBLIC_ACCESS_REQUIRED: true } as any,
      tokenKey: "token",
      refreshTokenKey: "refresh",
      storeIdKey: "store-id",
    });
  });

  it("adds the public token to an operation", async () => {
    const headers = await captured.options.extraHeaders({ operation: operation(), anonymous: false });
    expect(headers["bop-auth"]).toBe("Bearer public-token");
    expect(headers.nonce).toBe("nonce-1");
  });

  // The session refresh runs inside the public token request's own auth link: waiting here deadlocks.
  it("does not wait for the public token without an operation", async () => {
    const headers = await captured.options.extraHeaders({ operation: undefined, anonymous: true });
    expect(PublicAccessTokenService.getToken).not.toHaveBeenCalled();
    expect(headers).toEqual({ "user-agent": "store-agent" });
  });

  it("skips the public token when the operation asks to", async () => {
    await captured.options.extraHeaders({ operation: operation({ "x-skip-public-auth": "true" }), anonymous: false });
    expect(PublicAccessTokenService.getToken).not.toHaveBeenCalled();
  });
});
