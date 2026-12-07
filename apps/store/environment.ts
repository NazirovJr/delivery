import { STORE_SERVER_MODES, StoreServerMode } from "@/lib/mode/store-mode";

export interface StoreEnvironment {
  GRAPHQL_URL: string;
  WS_GRAPHQL_URL: string;
  PUBLIC_ACCESS_REQUIRED: boolean;
}

// Dastras: set EXPO_PUBLIC_API_URL (for example https://api.dastras.tj) in .env
// or eas.json. Without it, a development build uses a backend on this computer.
if (!__DEV__ && !/^https:\/\//.test(process.env.EXPO_PUBLIC_API_URL ?? "") && process.env.EXPO_PUBLIC_ALLOW_HTTP_API !== "1") {
  throw new Error("EXPO_PUBLIC_API_URL must be set to an https:// URL in release builds (EXPO_PUBLIC_ALLOW_HTTP_API=1 allows http for a local backend).");
}
const API_URL = (process.env.EXPO_PUBLIC_API_URL || "http://localhost:8000").replace(/\/+$/, "");

const MULTI_VENDOR_ENVIRONMENT: StoreEnvironment = {
  GRAPHQL_URL: `${API_URL}/graphql`,
  WS_GRAPHQL_URL: `${API_URL.replace(/^http/, "ws")}/graphql`,
  PUBLIC_ACCESS_REQUIRED: true,
};

// Single-vendor endpoints fall back to our own API, never a third-party host.
const getSingleVendorEnvironment = (): StoreEnvironment => ({
  GRAPHQL_URL:
    process.env.EXPO_PUBLIC_SINGLE_VENDOR_GRAPHQL_URL ?? MULTI_VENDOR_ENVIRONMENT.GRAPHQL_URL,
  WS_GRAPHQL_URL:
    process.env.EXPO_PUBLIC_SINGLE_VENDOR_WS_GRAPHQL_URL ?? MULTI_VENDOR_ENVIRONMENT.WS_GRAPHQL_URL,
  PUBLIC_ACCESS_REQUIRED: true,
});

const getEnvVars = (
  mode: StoreServerMode = STORE_SERVER_MODES.MULTI,
): StoreEnvironment =>
  mode === STORE_SERVER_MODES.SINGLE
    ? getSingleVendorEnvironment()
    : MULTI_VENDOR_ENVIRONMENT;

export default getEnvVars;
