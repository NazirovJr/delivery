import AsyncStorage from "@react-native-async-storage/async-storage";
import i18next from "@/i18next";
import * as Location from "expo-location";
import * as TaskManager from "expo-task-manager";
import { Platform } from "react-native";

import { getAppLocale } from "@/lib/utils/methods/app-locale";
import { getSecureItem } from "@/lib/services/secure-storage";
import { createAuthSession, isSessionErrorCode, logger } from "@dastras/core";

import { isNetworkFailure, LocationPoint, locationQueue } from "@/lib/services/location-queue";
import { createRiderTokens } from "@/lib/services/rider-tokens";

export const RIDER_LOCATION_TASK = "RIDER_LOCATION";
const CONFIG_KEY = "rider.background-location.config.v1";
const LAST_FIX_KEY = "rider.background-location.last-fix.v1";

type BackgroundConfig = {
  graphqlUrl: string;
  tokenKey: string;
  refreshTokenKey: string;
  publicToken?: string | null;
  nonce?: string | null;
};

type StoredFix = {
  latitude: number;
  longitude: number;
  recordedAt: number;
};

const distanceMeters = (from: StoredFix, to: StoredFix) => {
  const radians = (value: number) => (value * Math.PI) / 180;
  const latitudeDelta = radians(to.latitude - from.latitude);
  const longitudeDelta = radians(to.longitude - from.longitude);
  const a =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(radians(from.latitude)) *
      Math.cos(radians(to.latitude)) *
      Math.sin(longitudeDelta / 2) ** 2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

const transmitLocation = async (
  config: BackgroundConfig,
  location: Location.LocationObject,
) => {
  if ((location.coords.accuracy ?? Infinity) > 50) return;
  const nextFix: StoredFix = {
    latitude: location.coords.latitude,
    longitude: location.coords.longitude,
    recordedAt: location.timestamp,
  };
  const stored = await AsyncStorage.getItem(LAST_FIX_KEY);
  const previous = stored ? (JSON.parse(stored) as StoredFix) : null;
  if (
    previous &&
    (nextFix.recordedAt - previous.recordedAt < 8000 ||
      distanceMeters(previous, nextFix) < 20)
  ) {
    return;
  }

  const locale = await getAppLocale("en");
  // Same lock as the Apollo client: when the app is alive, both share one refresh exchange.
  const session = createAuthSession({
    tokens: createRiderTokens(config.tokenKey, config.refreshTokenKey),
    httpUri: config.graphqlUrl,
    lockKey: config.tokenKey,
    requestHeaders: async () => ({
      "x-platform": Platform.OS,
      "accept-language": locale,
      "user-agent": `Dastras-Courier/${Platform.OS}`,
      ...(config.publicToken ? { "bop-auth": `Bearer ${config.publicToken}` } : {}),
      ...(config.nonce ? { nonce: config.nonce } : {}),
    }),
    onSessionExpired: () => {},
  });
  let token = await session.getAccessToken();
  if (!token) return;
  const headers = (publicToken = config.publicToken) => ({
    "Content-Type": "application/json",
    authorization: `Bearer ${token}`,
    "x-platform": Platform.OS,
    "accept-language": locale,
    "user-agent": `Dastras-Courier/${Platform.OS}`,
    ...(publicToken ? {"bop-auth": `Bearer ${publicToken}`} : {}),
    ...(config.nonce ? {nonce: config.nonce} : {}),
  });
  const point: LocationPoint = {
    latitude: String(location.coords.latitude),
    longitude: String(location.coords.longitude),
    accuracy: location.coords.accuracy,
    heading: location.coords.heading,
    speed: location.coords.speed,
    deviceTimestamp: new Date(location.timestamp).toISOString(),
  };
  const bodyOf = (variables: LocationPoint) =>
    JSON.stringify({
      query: `mutation BackgroundRiderLocation($latitude: String!, $longitude: String!, $accuracy: Float, $heading: Float, $speed: Float, $deviceTimestamp: String) { updateRiderLocation(latitude: $latitude, longitude: $longitude, accuracy: $accuracy, heading: $heading, speed: $speed, deviceTimestamp: $deviceTimestamp) { _id } }`,
      variables,
    });
  const send = async (publicToken = config.publicToken, variables = point) => {
    const response = await fetch(config.graphqlUrl, {
      method: "POST",
      headers: headers(publicToken),
      body: bodyOf(variables),
    });
    return {response, payload: await response.json()};
  };
  let result;
  try {
    result = await send();
  } catch (error) {
    // No answer at all: keep the fix, the queue is flushed on the next successful send or reconnect.
    if (isNetworkFailure(error)) {
      locationQueue.push(point);
      await AsyncStorage.setItem(LAST_FIX_KEY, JSON.stringify(nextFix));
    }
    throw error;
  }
  let {response, payload} = result;
  if (payload.errors?.some((e: {extensions?: {code?: unknown}}) => isSessionErrorCode(e.extensions?.code))) {
    if ((await session.refresh(token)) === "ok") {
      token = await session.getAccessToken();
      ({response, payload} = await send());
    }
  }
  if (payload.errors?.length && config.nonce) {
    const tokenResponse = await fetch(config.graphqlUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-platform": Platform.OS,
        "accept-language": locale,
        "user-agent": `Dastras-Courier/${Platform.OS}`,
        nonce: config.nonce,
      },
      body: JSON.stringify({
        query: "mutation BackgroundPublicToken { metricsGeneral { experience hehe } }",
      }),
    });
    const tokenPayload = await tokenResponse.json();
    const refreshedToken = tokenPayload.data?.metricsGeneral?.experience;
    if (refreshedToken) {
      config.publicToken = refreshedToken;
      await AsyncStorage.setItem(CONFIG_KEY, JSON.stringify(config));
      ({response, payload} = await send(refreshedToken));
    }
  }
  if (!response.ok || payload.errors?.length) {
    throw new Error(payload.errors?.[0]?.message || "Background location failed");
  }
  await AsyncStorage.setItem(LAST_FIX_KEY, JSON.stringify(nextFix));
  // Back online: the points queued while offline go out oldest first.
  void locationQueue.flush(async (queued) => {
    const sent = await send(config.publicToken, queued);
    if (!sent.response.ok || sent.payload.errors?.length) throw new Error("Queued location rejected");
  });
};

TaskManager.defineTask(RIDER_LOCATION_TASK, async ({data, error}) => {
  if (error || !data) return;
  const storedConfig = await AsyncStorage.getItem(CONFIG_KEY);
  if (!storedConfig) return;
  const config = JSON.parse(storedConfig) as BackgroundConfig;
  const locations = (data as {locations?: Location.LocationObject[]}).locations;
  const latest = locations?.[locations.length - 1];
  if (!latest) return;
  try {
    await transmitLocation(config, latest);
  } catch (taskError) {
    logger.error("Background location update failed", taskError);
  }
});

export const startBackgroundLocation = async (config: BackgroundConfig) => {
  const foreground = await Location.getForegroundPermissionsAsync();
  if (foreground.status !== "granted") return false;
  const background = await Location.getBackgroundPermissionsAsync();
  if (background.status !== "granted") return false;
  await AsyncStorage.setItem(CONFIG_KEY, JSON.stringify(config));
  if (await Location.hasStartedLocationUpdatesAsync(RIDER_LOCATION_TASK)) {
    return true;
  }
  await Location.startLocationUpdatesAsync(RIDER_LOCATION_TASK, {
    accuracy: Location.Accuracy.High,
    distanceInterval: 25,
    timeInterval: 10000,
    pausesUpdatesAutomatically: false,
    activityType: Location.ActivityType.AutomotiveNavigation,
    deferredUpdatesDistance: 25,
    deferredUpdatesInterval: 10000,
    showsBackgroundLocationIndicator: true,
    foregroundService: {
      notificationTitle: i18next.t("Dastras delivery tracking"),
      notificationBody: i18next.t("Sharing your location for active deliveries"),
      killServiceOnDestroy: false,
    },
  });
  return true;
};

export const stopBackgroundLocation = async () => {
  if (await Location.hasStartedLocationUpdatesAsync(RIDER_LOCATION_TASK)) {
    await Location.stopLocationUpdatesAsync(RIDER_LOCATION_TASK);
  }
  await AsyncStorage.removeItem(CONFIG_KEY);
  await AsyncStorage.removeItem(LAST_FIX_KEY);
};
