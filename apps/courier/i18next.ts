import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Localization from "expo-localization";
import i18next from "i18next";
import { initReactI18next } from "react-i18next";

// Import language files
import { en } from "./languages/en";
import { ru } from "./languages/ru";
import { tg } from "./languages/tg";
import { logger } from "@dastras/core";

// Define language resources
export const languageResources: { [key: string]: { translation: object } } = {
  en: { translation: en },
  ru: { translation: ru },
  tg: { translation: tg },
};

// Dastras: Tajik or Russian from the phone settings, otherwise Russian.
const deviceLanguage = Localization.getLocales()[0]?.languageCode;
const defaultLanguage = deviceLanguage === "tg" ? "tg" : "ru";

i18next.use(initReactI18next).init({
  lng: defaultLanguage,
  fallbackLng: ["ru", "en"],
  resources: languageResources,
  interpolation: {
    escapeValue: false,
  },
});

const applyStoredLanguage = async (): Promise<void> => {
  try {
    const storedLang = await AsyncStorage.getItem("enatega-language");
    const initialLang = languageResources[storedLang ?? ""] ? storedLang! : defaultLanguage;

    await i18next.changeLanguage(initialLang);
  } catch (error) {
    logger.error("Error initializing language:", error);
  }
};

applyStoredLanguage();

export default i18next;
