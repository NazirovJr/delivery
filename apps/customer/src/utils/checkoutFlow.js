// Pure decisions of the checkout screen (scripts/check-checkout.js).
const BANKNOTES = [20, 50, 100, 200, 500]

// Banknotes worth asking change from: above the sum, at most three
export const changeNotes = (total) => (total > 0 ? BANKNOTES.filter((note) => note > total).slice(0, 3) : [])

// Read by the courier and the merchant, so Russian whatever the app language. 0: no change needed
export function changeLine(choice) {
  if (choice === 0) return 'Без сдачи'
  return choice > 0 ? `Сдача с ${choice} сомони` : ''
}

export const orderInstructions = (choice, comment) => [changeLine(choice), (comment || '').trim()].filter(Boolean).join('\n')

// The first thing that stops the order, in the order it is checked; null when it can be sent
export function missingField(state) {
  if (state.forOther && !state.recipientOk) return 'recipient'
  if (!state.available) return 'unavailable'
  if (!state.scheduled && !state.open) return 'closed'
  if (state.zoneBlocked) return 'zone'
  if (state.isRun && !state.runAt) return 'run'
  if (state.timeTooSoon) return 'time'
  if (!state.cartCount) return 'cart'
  if (state.belowMinimum) return 'minimum'
  if (state.isPickup || state.demoPlace) return null
  if (!state.location?._id) return 'address'
  return state.location.details?.trim() || state.hasVoice ? null : 'landmark'
}

// The `address` of placeOrder. A pickup needs only some point: the current place, else the merchant's
export function orderAddress({ isPickup, location, merchantCoordinates, demo, demoZoneId }) {
  if (isPickup) {
    return {
      label: 'Current Location',
      deliveryAddress: 'Pickup',
      details: 'User will pick up the order',
      longitude: '' + (location?.longitude ?? merchantCoordinates?.[0]),
      latitude: '' + (location?.latitude ?? merchantCoordinates?.[1])
    }
  }
  return {
    // The server takes the voice note of this saved address
    ...(location._id ? { _id: location._id } : {}),
    label: location.label,
    deliveryAddress: location.deliveryAddress,
    details: location.details,
    longitude: '' + location.longitude,
    latitude: '' + location.latitude,
    // The demo flags are lost when an address is picked again, so they are derived anew
    isDemoDefaultLocation: demo || !!location.isDemoDefaultLocation,
    demoZoneId: location.demoZoneId || demoZoneId || null
  }
}

export const orderItems = (cart) => cart?.map((food) => ({
  food: food?._id,
  quantity: food?.quantity,
  variation: food?.variation._id,
  addons: food?.addons
    ? food.addons.map(({ _id, options }) => ({ _id, options: options.map(({ _id }) => _id) }))
    : [],
  specialInstructions: food?.specialInstructions
}))
