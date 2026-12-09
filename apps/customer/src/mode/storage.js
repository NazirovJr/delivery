import AsyncStorage from '@react-native-async-storage/async-storage'

const SHARED_KEYS = new Set([
  'enatega-language',
  'enatega-language-name',
  'appTheme',
  'knownOrderOrigins',
  'pendingOrderNavigation'
])

// Key layout kept from the two-mode app so existing installs keep their data.
export const getModeStorageKey = key =>
  SHARED_KEYS.has(key) ? key : `@enatega/multi/${key}`

export const getModeItem = key => AsyncStorage.getItem(getModeStorageKey(key))

export const setModeItem = (key, value) =>
  AsyncStorage.setItem(getModeStorageKey(key), value)

export const removeModeItem = key =>
  AsyncStorage.removeItem(getModeStorageKey(key))

export const migrateMultivendorStorage = async() => {
  const keys = ['restaurant', 'cartItems', 'coupon', '@lastNotificationHandledId']

  await Promise.all(keys.map(async(key) => {
    const scopedKey = getModeStorageKey(key)
    const [legacyValue, scopedValue] = await Promise.all([
      AsyncStorage.getItem(key),
      AsyncStorage.getItem(scopedKey)
    ])

    if (legacyValue !== null && scopedValue === null) {
      await AsyncStorage.setItem(scopedKey, legacyValue)
    }
    if (legacyValue !== null) await AsyncStorage.removeItem(key)
  }))
}
