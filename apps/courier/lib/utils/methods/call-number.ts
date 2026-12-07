import i18next from "i18next";
import { Alert, Linking } from "react-native";

// No canOpenURL here: on Android 11+ it reports tel: as unsupported unless the manifest declares it.
export const callNumber = (phoneNumber: string) => {
  const digits = phoneNumber.replace(/[^\d+]/g, "");
  if (!digits) {
    Alert.alert(i18next.t("No phone number"));
    return;
  }
  Linking.openURL(`tel:${digits}`).catch(() => Alert.alert(i18next.t("Could not start the call")));
};
