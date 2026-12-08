import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

export const setupNotificationHandler = () =>
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldPlaySound: true,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });

export interface PushOptions {
  // Ask for permission when it is not decided yet (sign-in screens). Without it, only an existing grant counts.
  askPermission?: boolean;
  // Android channel to create before the token is requested.
  androidChannel?: boolean;
}

// The Expo push token, or null when push is unavailable (emulator, no permission, no EAS project).
export async function registerForPush({ askPermission = true, androidChannel = true }: PushOptions = {}): Promise<string | null> {
  try {
    if (!Device.isDevice) return null;
    if (androidChannel && Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("default", {
        name: "default",
        importance: Notifications.AndroidImportance.MAX,
      });
    }
    const current = await Notifications.getPermissionsAsync();
    let granted = current.status === "granted" || current.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL;
    if (!granted && askPermission) {
      const asked = await Notifications.requestPermissionsAsync({
        ios: { allowProvisional: true, allowAlert: true, allowBadge: true, allowSound: true },
      });
      granted = asked.status === "granted" || asked.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL;
    }
    if (!granted) return null;
    const projectId = Constants.expoConfig?.extra?.eas?.projectId;
    if (!projectId) return null;
    return (await Notifications.getExpoPushTokenAsync({ projectId })).data;
  } catch {
    return null;
  }
}
