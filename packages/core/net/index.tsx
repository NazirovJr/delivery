import NetInfo, { NetInfoState } from "@react-native-community/netinfo";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { onApiAnswer } from "./reachability";

// «Online» unless the OS says otherwise: an unknown state must not show a false alarm.
export const isOnlineState = (state: Pick<NetInfoState, "isConnected" | "isInternetReachable">) =>
  state.isConnected !== false && state.isInternetReachable !== false;

// On every network change Android reports its own Google check, and NetInfo does not correct it if our API was
// already answering. So a successful probe is listened to directly. Returns the unsubscribe function.
export function subscribeOnline(fn: (online: boolean) => void): () => void {
  let connected = true;
  const stopState = NetInfo.addEventListener((state) => {
    connected = state.isConnected !== false;
    fn(isOnlineState(state));
  });
  const stopAnswer = onApiAnswer(() => {
    if (connected) fn(true);
  });
  return () => {
    stopState();
    stopAnswer();
  };
}

export function useIsOnline(): boolean {
  const [online, setOnline] = useState(true);
  useEffect(() => subscribeOnline(setOnline), []);
  return online;
}

// Runs `fn` each time the connection comes back after being lost.
export function useOnReconnect(fn: () => void) {
  const latest = useRef(fn);
  latest.current = fn;
  useEffect(() => subscribeReconnect(() => latest.current()), []);
}

// For code outside React (queues, services). Returns the unsubscribe function.
export function subscribeReconnect(fn: () => void): () => void {
  let wasOnline: boolean | undefined;
  return subscribeOnline((online) => {
    if (wasOnline === false && online) fn();
    wasOnline = online;
  });
}

// A strip under the status bar while the device is offline. Mount once near the root, `label` is translated.
export function OfflineBanner({ label }: { label: string }) {
  const online = useIsOnline();
  const insets = useSafeAreaInsets();
  if (online) return null;
  return (
    <View pointerEvents="none" style={[styles.bar, { paddingTop: insets.top + 4 }]} accessibilityRole="alert">
      <Text style={styles.text}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { position: "absolute", top: 0, left: 0, right: 0, zIndex: 1000, backgroundColor: "#B3261E", paddingBottom: 4, alignItems: "center" },
  text: { color: "#FFFFFF", fontSize: 13, fontWeight: "600" },
});
