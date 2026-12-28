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

// The one source of truth for the UI language code (Settings, LanguageModal, Account read it).
export const currentLanguage = () => {
  const code = String(i18next.language || '').slice(0, 2)
  return code in languageResources ? code : 'ru'
}

// The user's own choice: kept for the next starts and applied at once
export const chooseLanguage = async(code, name) => {
  try {
    await AsyncStorage.setItem('enatega-language', code)
    await AsyncStorage.setItem('enatega-language-name', name)
  } catch (error) {
    logger.error('Error saving the language', error)
  }
  await i18next.changeLanguage(code)
}

// Async function to detect and set language
const detectAndSetLanguage = async() => {
  try {
    const storedLanguage = await AsyncStorage.getItem('enatega-language')
    const systemLanguage = Localization?.locale?.split('-')[0]
    const availableLanguages = Object.keys(languageResources)

    // Stored choice wins, then the system language if supported, else Russian
    let languageToUse = 'ru'
    if (storedLanguage && availableLanguages.includes(storedLanguage)) {
      languageToUse = storedLanguage
    } else if (availableLanguages.includes(systemLanguage)) {
      languageToUse = systemLanguage
    }

    await i18next.changeLanguage(languageToUse)

  } catch (error) {
    logger.error('Error detecting or setting language', error)
  }
}

detectAndSetLanguage()

export default i18next
