import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Localization from "expo-localization";
import i18next from "i18next";
import { initReactI18next } from "react-i18next";

import { en } from "./languages/en";
import { ru } from "./languages/ru";
import { tg } from "./languages/tg";

export const LANGUAGES = ["ru", "tg", "en"] as const;
export type Language = (typeof LANGUAGES)[number];

const LANGUAGE_KEY = "lang";

const normalize = (lang?: string | null): Language =>
  LANGUAGES.includes(lang as Language) ? (lang as Language) : "ru";

export const setAppLanguage = async (lang: Language) => {
  await AsyncStorage.setItem(LANGUAGE_KEY, lang);
  await i18next.changeLanguage(lang);
};

const init = async () => {
  const stored = await AsyncStorage.getItem(LANGUAGE_KEY);
  const system = Localization.getLocales()[0]?.languageCode;
  await i18next.use(initReactI18next).init({
    lng: normalize(stored ?? (system === "tg" ? "tg" : "ru")),
    fallbackLng: "ru",
    resources: { ru: { translation: ru }, tg: { translation: tg }, en: { translation: en } },
    interpolation: { escapeValue: false },
  });
};

export const i18nReady = init();
export default i18next;
