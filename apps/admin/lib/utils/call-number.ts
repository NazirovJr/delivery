import i18next from "i18next";
import { Alert, Linking } from "react-native";

// No canOpenURL: on Android 11+ it reports tel: as unsupported unless the manifest declares it.
export const callNumber = (phone?: string | null) => {
  const digits = (phone ?? "").replace(/[^\d+]/g, "");
  if (!digits) {
    Alert.alert(i18next.t("common.noPhone"));
    return;
  }
  Linking.openURL(`tel:${digits}`).catch(() => Alert.alert(i18next.t("common.callFailed")));
};
