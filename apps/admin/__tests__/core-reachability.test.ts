import NetInfo from "@react-native-community/netinfo";
import { configureReachability, isOnlineState, livezUrl } from "@dastras/core";

jest.mock("expo-secure-store", () => ({}));

describe("livezUrl", () => {
  it("keeps the origin and drops the path, query and fragment", () => {
    expect(livezUrl("https://api.dastras.tj/graphql")).toBe("https://api.dastras.tj/livez");
    expect(livezUrl("http://10.0.2.2:8000/graphql?x=1#y")).toBe("http://10.0.2.2:8000/livez");
  });
  it("is null for anything that is not an http(s) URL", () => {
    expect(livezUrl("")).toBeNull();
    expect(livezUrl(undefined)).toBeNull();
    expect(livezUrl("ws://api.dastras.tj/ws")).toBeNull();
  });
});

describe("configureReachability", () => {
  it("points NetInfo at the API and treats only a 200 as reachable", async () => {
    const configure = jest.spyOn(NetInfo, "configure").mockImplementation(() => undefined);
    configureReachability("https://api.dastras.tj/graphql");
    const config = configure.mock.calls[0][0] as any;
    expect(config.reachabilityUrl).toBe("https://api.dastras.tj/livez");
    // Without this Android never runs the probe and reports its own check against Google.
    expect(config.useNativeReachability).toBe(false);
    expect(await config.reachabilityTest({ status: 200 })).toBe(true);
    expect(await config.reachabilityTest({ status: 503 })).toBe(false);
    configure.mockRestore();
  });
  it("does nothing without a usable URL", () => {
    const configure = jest.spyOn(NetInfo, "configure").mockImplementation(() => undefined);
    configureReachability("");
    expect(configure).not.toHaveBeenCalled();
    configure.mockRestore();
  });
});

describe("isOnlineState", () => {
  it("is offline when the device has no connection or the probe failed", () => {
    expect(isOnlineState({ isConnected: false, isInternetReachable: false })).toBe(false);
    expect(isOnlineState({ isConnected: true, isInternetReachable: false })).toBe(false);
  });
  it("is online when reachable or still unknown", () => {
    expect(isOnlineState({ isConnected: true, isInternetReachable: true })).toBe(true);
    expect(isOnlineState({ isConnected: true, isInternetReachable: null })).toBe(true);
  });
});
