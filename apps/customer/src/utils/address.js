// Pure rules of the delivery address: the point on the map plus words.

const COORDINATE = /^-?\d{1,3}\.\d+$/
const PLUS_CODE = /\b[23456789CFGHJMPQRVWX]{2,8}\+[23456789CFGHJMPQRVWX]{2,3}\b/gi

// Geocoder text without coordinates and plus codes: they are never shown as an address
export const addressLine = (text) => {
  if (!text || text === 'Current Location') return ''
  return String(text)
    .split(',')
    .map((part) => part.replace(PLUS_CODE, '').trim())
    .filter((part) => part && !COORDINATE.test(part))
    .join(', ')
}

// What is saved as the address line. A line that only repeated the old words follows the new ones.
export const savedAddressText = (line, landmark, oldLandmark) => {
  const text = addressLine(line)
  return text && text !== (oldLandmark || '').trim() ? text : landmark.trim()
}

export const samePoint = (a, b) => Math.abs(a.latitude - b.latitude) < 1e-4 && Math.abs(a.longitude - b.longitude) < 1e-4

export const addressSummary = (address) =>
  [...new Set([addressLine(address?.deliveryAddress), (address?.details || '').trim()].filter(Boolean))].join('\n')

// Params that open a saved address on the delivery place screen
export const editParams = (address) => {
  const [longitude, latitude] = address.location.coordinates
  return {
    id: address._id,
    label: address.label,
    deliveryAddress: address.deliveryAddress,
    details: address.details,
    latitude: Number(latitude),
    longitude: Number(longitude)
  }
}

// After saving, a list opened only to choose a place is closed together with the screen
export const stepsAfterSave = (routes) => {
  const below = routes[routes.length - 2]
  return below?.name === 'Addresses' && below.params?.pick && routes.length > 2 ? 2 : 1
}
