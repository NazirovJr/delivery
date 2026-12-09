import i18next from "i18next";
import { Alert, Linking, Platform } from "react-native";

// Each app passes the translation keys of its own message files.
export interface CallNumberKeys {
  noPhone: string;
  failed: string;
}

// No canOpenURL: on Android 11+ it reports tel: as unsupported unless the manifest declares it.
export const callNumber = (phone: string | null | undefined, keys: CallNumberKeys) => {
  const digits = (phone ?? "").replace(/[^\d+]/g, "");
  if (!digits) {
    Alert.alert(i18next.t(keys.noPhone));
    return;
  }
  Linking.openURL(`${Platform.OS === "ios" ? "telprompt" : "tel"}:${digits}`).catch(() => Alert.alert(i18next.t(keys.failed)));
};
