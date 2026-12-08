import i18next from 'i18next'
import { initReactI18next } from 'react-i18next'
import * as Localization from 'expo-localization'
import AsyncStorage from '@react-native-async-storage/async-storage'

import { en } from './translations/en'
import { ru } from './translations/ru'
import { tg } from './translations/tg'
import { supportTranslations } from './translations/support'
import { logger } from '@dastras/core'

const withSupportTranslations = (language, translations) => ({
  ...translations,
  ...supportTranslations[language]
})

export const languageResources = {
  en: { translation: withSupportTranslations('en', en) },
  ru: { translation: withSupportTranslations('ru', ru) },
  tg: { translation: withSupportTranslations('tg', tg) }
}

// Initialize i18next synchronously with fallback language
i18next.use(initReactI18next).init({
  compatibilityJSON: 'v3',
  lng: 'ru', // Dastras: Russian by default, Tajik and English selectable
  fallbackLng: ['ru', 'en'],
  resources: languageResources,
  interpolation: {
    escapeValue: false // React already escapes by default
  }
})

// Async function to detect and set language
const detectAndSetLanguage = async() => {
  try {
    const storedLanguage = await AsyncStorage.getItem('enatega-language')
    const systemLanguage = Localization?.locale?.split('-')[0]
    const availableLanguages = Object.keys(languageResources)

    // Prefer stored language if available, else system language if supported, else fallback to 'en'
    let languageToUse = 'ru'
    if (storedLanguage && availableLanguages.includes(storedLanguage)) {
      languageToUse = storedLanguage
    } else if (availableLanguages.includes(systemLanguage)) {
      languageToUse = systemLanguage
    }

    await i18next.changeLanguage(languageToUse)

    // Optionally clear stored language keys if you want fresh detection next time
    await AsyncStorage.removeItem('enatega-language')
    await AsyncStorage.removeItem('enatega-language-name')
  } catch (error) {
    logger.error('Error detecting or setting language', error)
  }
}

detectAndSetLanguage()

export default i18next
