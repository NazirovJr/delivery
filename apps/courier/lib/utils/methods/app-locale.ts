import AsyncStorage from "@react-native-async-storage/async-storage";
import i18next from "i18next";

// Single source of truth for the API locale: active i18next language, else the stored choice.
export const getAppLocale = async (fallback = "ru"): Promise<string> =>
  i18next.language ||
  (await AsyncStorage.getItem("enatega-language")) ||
  fallback;
