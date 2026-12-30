// When the saved data on screen was last fetched from the server
const BY_ID = ['Restaurant', 'Order']
const WHOLE = ['GetUsersActiveOrders', 'GetUsersPastOrders']
const MAX_KEYS = 40
// A menu just fetched (the dish screen, the cart, the screen under it) is not downloaded again
const MENU_FRESH_MS = 60 * 1000

export const menuFetchPolicy = (fetchedAt, now = Date.now()) =>
  fetchedAt && now - fetchedAt < MENU_FRESH_MS ? 'cache-first' : 'cache-and-network'

export function dataTimeKey(operationName, variables) {
  if (BY_ID.includes(operationName)) return variables?.id ? `${operationName}:${variables.id}` : null
  return WHOLE.includes(operationName) ? operationName : null
}

export function createDataTimes({ storage, storageKey, now = Date.now, onError = () => {} }) {
  let times = {}
  const listeners = new Set()
  const notify = () => listeners.forEach((listener) => listener())
  const write = () => Promise.resolve(storage.setItem(storageKey, JSON.stringify(times))).catch(onError)

  return {
    async load() {
      try {
        const saved = JSON.parse((await storage.getItem(storageKey)) || '{}')
        // A request answered while the disk was read is newer
        times = { ...saved, ...times }
        notify()
      } catch (error) {
        onError(error)
      }
    },
    record(key) {
      if (!key) return
      const entries = Object.entries({ ...times, [key]: now() })
      times = Object.fromEntries(entries.sort((a, b) => b[1] - a[1]).slice(0, MAX_KEYS))
      write()
      notify()
    },
    clear() {
      times = {}
      Promise.resolve(storage.removeItem(storageKey)).catch(onError)
      notify()
    },
    // null when unknown
    latest: (keys) => Math.max(0, ...keys.map((key) => times[key] || 0)) || null,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    }
  }
}
