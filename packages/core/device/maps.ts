import Constants from "expo-constants";
import { Platform } from "react-native";

// Whether the map can render: Android needs the Google Maps key baked in at build time
// (flag from packages/core/maps-config.js); iOS falls back to Apple Maps.
export const mapsAvailable = (): boolean =>
  Platform.OS !== "android" || !!(Constants.expoConfig?.extra as { googleMapsAndroid?: boolean } | undefined)?.googleMapsAndroid;

// Navigator link: geo: on Android, https maps link as the fallback.
export const mapsUrls = (lat: number, lng: number, label: string) => ({
  native: `geo:${lat},${lng}?q=${lat},${lng}(${encodeURIComponent(label)})`,
  web: `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`,
});
