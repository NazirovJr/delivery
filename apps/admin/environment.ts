// Set EXPO_PUBLIC_API_URL (for example https://api.dastras.tj) in .env or eas.json.
// Without it a development build talks to a backend on this computer.
if (!__DEV__ && !/^https:\/\//.test(process.env.EXPO_PUBLIC_API_URL ?? "") && process.env.EXPO_PUBLIC_ALLOW_HTTP_API !== "1") {
  throw new Error("EXPO_PUBLIC_API_URL must be set to an https:// URL in release builds (EXPO_PUBLIC_ALLOW_HTTP_API=1 allows http for a local backend).");
}
const API_URL = (process.env.EXPO_PUBLIC_API_URL || "http://localhost:8000").replace(/\/+$/, "");

export const UPLOAD_URL = `${API_URL}/office/upload`;
export const GRAPHQL_URL = `${API_URL}/graphql`;
export const WS_GRAPHQL_URL = `${API_URL.replace(/^http/, "ws")}/graphql`;
