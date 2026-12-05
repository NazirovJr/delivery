import { loadDevMessages, loadErrorMessages } from "@apollo/client/dev";
import { Platform } from "react-native";

import {
  DEFAULT_RIDER_SERVER_MODE,
  RIDER_SERVER_MODES,
  RiderServerMode,
} from "@/lib/mode/rider-mode";

// Dastras: set EXPO_PUBLIC_API_URL (for example https://api.dastras.tj) in .env
// or eas.json. Without it, a development build uses a backend on this computer.
const API_URL = (process.env.EXPO_PUBLIC_API_URL || "http://localhost:8000").replace(/\/+$/, "");
const MULTI_GRAPHQL_URL = process.env.EXPO_PUBLIC_GRAPHQL_URL ?? `${API_URL}/graphql`;
const MULTI_WS_GRAPHQL_URL =
  process.env.EXPO_PUBLIC_WS_GRAPHQL_URL ?? `${API_URL.replace(/^http/, "ws")}/graphql`;
const SINGLE_GRAPHQL_URL =
  process.env.EXPO_PUBLIC_SINGLE_VENDOR_GRAPHQL_URL;
const SINGLE_WS_GRAPHQL_URL =
  process.env.EXPO_PUBLIC_SINGLE_VENDOR_WS_GRAPHQL_URL;

const singleVendorGraphqlUrl = () => {
  if (!__DEV__ && (!SINGLE_GRAPHQL_URL || !SINGLE_GRAPHQL_URL.startsWith("https://"))) {
    throw new Error("EXPO_PUBLIC_SINGLE_VENDOR_GRAPHQL_URL must use HTTPS in release builds.");
  }
  return SINGLE_GRAPHQL_URL ?? "https://enatega-multivendor-api-production-9b09.up.railway.app/graphql";
};

const singleVendorWsUrl = () => {
  if (!__DEV__ && (!SINGLE_WS_GRAPHQL_URL || !SINGLE_WS_GRAPHQL_URL.startsWith("wss://"))) {
    throw new Error("EXPO_PUBLIC_SINGLE_VENDOR_WS_GRAPHQL_URL must use WSS in release builds.");
  }
  return SINGLE_WS_GRAPHQL_URL ?? "wss://enatega-multivendor-api-production-9b09.up.railway.app/graphql";
};

let devMessagesLoaded = false;

export interface RiderEnvironment {
  GRAPHQL_URL: string;
  WS_GRAPHQL_URL: string;
  GOOGLE_MAPS_KEY: string | undefined;
  ENVIRONMENT: "development" | "production";
  PUBLIC_ACCESS_REQUIRED: boolean;
}

const getEnvVars = (
  mode: RiderServerMode = DEFAULT_RIDER_SERVER_MODE,
): RiderEnvironment => {
  if (__DEV__ && !devMessagesLoaded) {
    loadDevMessages();
    loadErrorMessages();
    devMessagesLoaded = true;
  }

  const isSingleVendor = mode === RIDER_SERVER_MODES.SINGLE;

  return {
    GRAPHQL_URL: isSingleVendor ? singleVendorGraphqlUrl() : MULTI_GRAPHQL_URL,
    WS_GRAPHQL_URL: isSingleVendor
      ? singleVendorWsUrl()
      : MULTI_WS_GRAPHQL_URL,
    GOOGLE_MAPS_KEY:
      Platform.OS === "ios"
        ? process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY_IOS
        : process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY_ANDROID,
    ENVIRONMENT: __DEV__ ? "development" : "production",
    PUBLIC_ACCESS_REQUIRED: true,
  };
};

export default getEnvVars;
