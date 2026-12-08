import * as SecureStore from 'expo-secure-store'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { logger } from '@dastras/core'

// SEC-003: The JWT is the primary auth credential. Persist it in the
// hardware-backed keystore (Android Keystore / iOS Keychain) via expo-secure-store
// instead of the unencrypted AsyncStorage SQLite DB.
//
// Legacy migration: any token previously written to AsyncStorage under the
//     'token' key is moved into SecureStore on first read, so existing sessions
//     survive the upgrade without forcing a re-login.

const LEGACY_TOKEN_KEY = 'token'
// Key name kept from the two-mode app so existing sessions survive.
const TOKEN_KEY = 'customer-token-multi'

const warnDev = (message, error) => {
  if (process.env.NODE_ENV !== 'production') {
    logger.warn(`[secureToken] ${message}`, error)
  }
}

export const setToken = async token => {
  if (token === null || token === undefined) {
    await deleteToken()
    return
  }
  try {
    await SecureStore.setItemAsync(TOKEN_KEY, token)
    // Drop any legacy plaintext copy once the secure copy is written.
    await AsyncStorage.removeItem(TOKEN_KEY).catch(() => {})
    await AsyncStorage.removeItem(LEGACY_TOKEN_KEY).catch(() => {})
  } catch (error) {
    warnDev('SecureStore.setItemAsync failed', error)
    throw error
  }
}

export const getToken = async () => {
  try {
    const secured = await SecureStore.getItemAsync(TOKEN_KEY)
    if (secured) return secured

    // Existing releases used the unscoped "token" key; migrate it once.
    const legacySecure = await SecureStore.getItemAsync(LEGACY_TOKEN_KEY)
    const legacy =
      legacySecure || await AsyncStorage.getItem(LEGACY_TOKEN_KEY)
    if (legacy) {
      await SecureStore.setItemAsync(TOKEN_KEY, legacy)
      await SecureStore.deleteItemAsync(LEGACY_TOKEN_KEY).catch(() => {})
      await AsyncStorage.removeItem(LEGACY_TOKEN_KEY).catch(() => {})
      return legacy
    }
    return null
  } catch (error) {
    warnDev('SecureStore.getItemAsync failed', error)
    return null
  }
}

export const deleteToken = async () => {
  try {
    await SecureStore.deleteItemAsync(TOKEN_KEY)
  } catch (error) {
    warnDev('SecureStore.deleteItemAsync failed', error)
  }
  // Always clear any legacy AsyncStorage copy too.
  await AsyncStorage.removeItem(TOKEN_KEY).catch(() => {})
}
