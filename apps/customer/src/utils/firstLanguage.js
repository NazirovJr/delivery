const CODES = ['tg', 'ru', 'en']

// A signed-in user has used the app before, even without a saved choice
export const needsLanguageQuestion = (stored, token) => !stored && !token

// The phone only decides which button is highlighted
export const highlightedLanguage = (phoneCode) => (CODES.includes(phoneCode) ? phoneCode : 'ru')
