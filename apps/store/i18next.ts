import i18next from "i18next";
import { initReactI18next } from "react-i18next";
import * as Localization from "expo-localization";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { ru } from "./languages/ru";

const LANGUAGE_LOADERS = {
  en: () => import("./languages/en").then((module) => module.en),
  ru: () => Promise.resolve(ru),
  tg: () => import("./languages/tg").then((module) => module.tg),
};
type SupportedLanguage = keyof typeof LANGUAGE_LOADERS;

const LANGUAGE_KEY = "lang";
const LEGACY_LANGUAGE_KEY = "enatega-language";
const DEFAULT_LANGUAGE: SupportedLanguage = "ru"; // Dastras

const normalizeLanguage = (language?: string | null): SupportedLanguage =>
  language && language in LANGUAGE_LOADERS
    ? (language as SupportedLanguage)
    : DEFAULT_LANGUAGE;

const getInitialLanguage = async (): Promise<string> => {
  const storedLang = await AsyncStorage.getItem(LANGUAGE_KEY);
  if (storedLang) return storedLang;

  const legacyLang = await AsyncStorage.getItem(LEGACY_LANGUAGE_KEY);
  if (legacyLang) {
    await AsyncStorage.setItem(LANGUAGE_KEY, legacyLang);
    await AsyncStorage.removeItem(LEGACY_LANGUAGE_KEY);
    return legacyLang;
  }

  return Localization.getLocales()[0]?.languageCode === "tg" ? "tg" : "ru";
};

const getLanguageResources = async (language: SupportedLanguage) => {
  const translation = await LANGUAGE_LOADERS[language]();
  return { [language]: { translation } };
};

const ensureLanguageResources = async (language: SupportedLanguage) => {
  if (i18next.hasResourceBundle(language, "translation")) return;

  const resources = await getLanguageResources(language);
  i18next.addResourceBundle(
    language,
    "translation",
    resources[language].translation,
    true,
    true,
  );
};

export const setAppLanguage = async (language?: string | null) => {
  const normalizedLanguage = normalizeLanguage(language);

  await ensureLanguageResources(DEFAULT_LANGUAGE);
  if (normalizedLanguage !== DEFAULT_LANGUAGE) {
    await ensureLanguageResources(normalizedLanguage);
  }

  await i18next.changeLanguage(normalizedLanguage);
  return normalizedLanguage;
};

// Registered synchronously: useTranslation skips its hooks while i18n is unset, so a later
// render with i18n present breaks the hook order ("Cannot read property 'current' of null").
i18next.use(initReactI18next).init({
  lng: DEFAULT_LANGUAGE,
  fallbackLng: DEFAULT_LANGUAGE,
  resources: { ru: { translation: ru } },
});

const initializeLanguage = async (): Promise<void> => {
  try {
    await setAppLanguage(await getInitialLanguage());
  } catch {
    // stay on the default language
  }
};

export const i18nReady = initializeLanguage();

export default i18next;
