// Idempotency key of an order attempt, kept until the server confirms the order.
export const ORDER_KEY_TTL_MS = 30 * 60 * 1000

// Computed from quotes, time or configuration, not chosen by the customer.
const COMPUTED = ['orderDate', 'deliveryCharges', 'taxationAmount', 'idempotencyKey', 'isDemoDefaultLocation', 'demoZoneId']

export function orderFingerprint(userId, input) {
  // A pickup order has no chosen address, only the current position
  const chosen = input.isPickedUp ? { ...input, address: undefined } : input
  return JSON.stringify({ userId, ...chosen }, (key, value) => {
    if (COMPUTED.includes(key) || value === null || value === '') return undefined
    // context/Location.js stores coordinates with 4 decimals
    if (key === 'latitude' || key === 'longitude') return Number(value).toFixed(4)
    return value
  })
}

export function createOrderKeys({ storage, uuid, now = Date.now, onError = () => {} }) {
  const memory = {}
  const storageKey = (slot) => `orderKey:${slot}`

  async function read(slot) {
    if (memory[slot] !== undefined) return memory[slot]
    try {
      return JSON.parse(await storage.getItem(storageKey(slot)))
    } catch (error) {
      onError(error)
      return null
    }
  }

  return {
    // Saved before the request is sent: the response may never arrive
    async claim(slot, fingerprint) {
      const last = await read(slot)
      const reuse = last?.fingerprint === fingerprint && now() - last.at < ORDER_KEY_TTL_MS
      const record = { key: reuse ? last.key : uuid(), fingerprint, at: now() }
      memory[slot] = record
      try {
        await storage.setItem(storageKey(slot), JSON.stringify(record))
      } catch (error) {
        onError(error)
      }
      return record.key
    },
    async clear(slot) {
      memory[slot] = null
      try {
        await storage.removeItem(storageKey(slot))
      } catch (error) {
        onError(error)
      }
    }
  }
}

const CLOSED = ['CANCELLED', 'CANCELLEDBYREST', 'DELIVERED', 'COMPLETED']

// `send(key)` resolves to an Apollo result. A reused key may return an order that is already over: then a new one is placed
export async function sendOnce(keys, slot, fingerprint, send) {
  let result = await send(await keys.claim(slot, fingerprint))
  if (CLOSED.includes(Object.values(result?.data ?? {})[0]?.orderStatus)) {
    await keys.clear(slot)
    result = await send(await keys.claim(slot, fingerprint))
  }
  if (result?.data) await keys.clear(slot)
  return result
}

// A second call while the first is running gets the same promise instead of sending again
export function singleFlight() {
  let pending = null
  return (task) => {
    if (!pending) pending = task().finally(() => { pending = null })
    return pending
  }
}
