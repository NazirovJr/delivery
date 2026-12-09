const captured: { options?: any } = {};

jest.mock("@dastras/core", () => ({
  createApolloClient: (options: any) => {
    captured.options = options;
    return { client: {} };
  },
}));
jest.mock("expo-router", () => ({ router: { replace: jest.fn() } }));
jest.mock("@react-native-async-storage/async-storage", () => ({}));
jest.mock("@/lib/services/public-access-token.service", () => ({
  __esModule: true,
  RIDER_PUBLIC_ACCESS_USER_AGENT: "rider-agent",
  default: { getToken: jest.fn(async () => "public-token"), getNonce: jest.fn(() => "nonce-1") },
}));
jest.mock("@/lib/services/rider-tokens", () => ({ createRiderTokens: jest.fn() }));
jest.mock("@/lib/services/secure-storage", () => ({ removeSecureItem: jest.fn() }));
jest.mock("@/lib/utils/methods/app-locale", () => ({ getAppLocale: jest.fn() }));
jest.mock("@/lib/utils/methods/custom-functions", () => ({ calculateDistance: jest.fn() }));
jest.mock("@/lib/utils/session", () => ({
  isInvalidRiderSessionError: jest.fn(),
  publishSessionInvalidation: jest.fn(),
}));

import PublicAccessTokenService from "@/lib/services/public-access-token.service";
import setupApollo from "./index";

const operation = (headers: Record<string, string> = {}) => ({ getContext: () => ({ headers }) });

describe("courier extraHeaders", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    setupApollo({
      environment: { GRAPHQL_URL: "http://x/graphql", WS_GRAPHQL_URL: "ws://x/graphql", PUBLIC_ACCESS_REQUIRED: true } as any,
      riderIdKey: "rider-id",
      tokenKey: "token",
      refreshTokenKey: "refresh",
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
    expect(headers).toEqual({ "user-agent": "rider-agent" });
  });

  it("skips the public token when the operation asks to", async () => {
    await captured.options.extraHeaders({ operation: operation({ "x-skip-public-auth": "true" }), anonymous: false });
    expect(PublicAccessTokenService.getToken).not.toHaveBeenCalled();
  });
});
