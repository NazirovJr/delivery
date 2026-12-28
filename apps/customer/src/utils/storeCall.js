import { isErrand } from './errand'

// The store button of an order: null for errands, parcels and stores without a phone.
export const storeCall = (order) => {
  const phone = order?.restaurant?.phone?.trim()
  if (!phone || isErrand(order)) return null
  const type = order.restaurant.shopType
  const labelKey = !type ? 'dsCallCafeOrShop' : type === 'restaurant' ? 'dsCallCafe' : 'dsCallShop'
  return { phone, labelKey }
}
