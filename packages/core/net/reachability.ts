import NetInfo from "@react-native-community/netinfo";
import { logger } from "../logger";

// «https://api.dastras.tj/graphql» -> «https://api.dastras.tj/livez»; null for anything that is not an http(s) URL.
export const livezUrl = (httpUri: string | null | undefined): string | null => {
  const match = /^(https?:\/\/[^/?#]+)/i.exec(String(httpUri ?? "").trim());
  return match ? `${match[1]}/livez` : null;
};

// NetInfo decides `isInternetReachable` by fetching a Google URL by default. Where Google is blocked the
// «no connection» banner then shows over a working API, so the probe is pointed at our own API.
export function configureReachability(httpUri: string | null | undefined): void {
  const url = livezUrl(httpUri);
  if (!url) return;
  try {
    NetInfo.configure({
      // Android otherwise trusts its own check against Google and never requests the URL below.
      useNativeReachability: false,
      reachabilityUrl: url,
      reachabilityMethod: "GET",
      reachabilityTest: async (response) => response.status === 200,
      reachabilityShortTimeout: 5 * 1000,
      reachabilityLongTimeout: 60 * 1000,
      reachabilityRequestTimeout: 15 * 1000,
    });
  } catch (error) {
    logger.warn("Reachability probe was not configured", error);
  }
}
