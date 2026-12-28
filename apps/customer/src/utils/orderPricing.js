// The server's rules (backend orders/services.py, place_order) in integer dirams, so halves round up like Decimal.
const cents = (value) => Math.round((Number(value) || 0) * 100)
const percentOf = (amount, percent) => Math.floor((amount * cents(percent) + 5000) / 10000)

/**
 * delivery: { state, base, freeFrom } from resolveDelivery; the free threshold is checked against goods after discount.
 * The minimum order is checked against goods before discount, without delivery and tax, pickup included.
 */
export function calculateOrderPricing({ cart = [], discountPercent = 0, taxPercent = 0, delivery = { state: 'pickup' }, tip = 0, minimumOrder = 0 }) {
  const goods = cart.reduce((total, item) => total + cents(item.price) * item.quantity, 0)
  const discount = percentOf(goods, discountPercent)
  const base = cents(delivery.base)
  const freeFrom = cents(delivery.freeFrom)
  const fee = freeFrom > 0 && goods - discount >= freeFrom ? 0 : base
  const tax = percentOf(goods - discount + fee, taxPercent)
  const tipCents = cents(tip)

  return {
    goods: goods / 100,
    discount: discount / 100,
    deliveryState: delivery.state,
    delivery: fee / 100,
    deliveryBase: base / 100,
    freeFrom: freeFrom / 100,
    freeRemaining: fee > 0 && freeFrom > 0 ? (freeFrom - goods + discount) / 100 : 0,
    tax: tax / 100,
    tip: tipCents / 100,
    total: (goods - discount + fee + tax + tipCents) / 100,
    missing: Math.max(cents(minimumOrder) - goods, 0) / 100
  }
}

/**
 * state: pickup | exact | approximate | loading | unavailable | unknown.
 * Only a server quote for a place the customer chose is exact. estimate: { base, freeFrom } or null.
 */
export function resolveDelivery({ pickup, placeChosen, quote, loading, failed, estimate }) {
  if (pickup) return { state: 'pickup' }
  if (loading) return { state: 'loading' }
  if (quote?.available) {
    return { state: placeChosen && !failed ? 'exact' : 'approximate', base: Number(quote.baseFee ?? quote.fee), freeFrom: Number(quote.freeFrom) || 0 }
  }
  if (quote && placeChosen) return { state: 'unavailable' }
  return estimate ? { state: 'approximate', ...estimate } : { state: 'unknown' }
}

// The server's delivery_fee without price areas, which the app does not know. distance: km or null.
export function estimateDelivery({ costType, deliveryRate, freeDeliveryFrom, ownDelivery, distance }) {
  const rate = Number(deliveryRate)
  if (!(rate >= 0)) return null
  const perKm = costType !== 'fixed'
  if (perKm && !Number.isFinite(distance)) return null
  const base = perKm ? Math.round(distance * rate * 100) / 100 || rate : rate
  return { base, freeFrom: ownDelivery ? 0 : Number(freeDeliveryFrom) || 0 }
}

// What an order button may show: the exact sum, an approximate one, or none.
export function totalKind({ deliveryState }) {
  if (deliveryState === 'exact' || deliveryState === 'pickup') return 'exact'
  if (deliveryState === 'approximate') return 'approximate'
  return 'none'
}

// ru: 1 товар, 2 товара, 5 товаров; en: 1 item, 2 items.
export function itemsKey(count, language) {
  if (String(language).startsWith('en')) return count === 1 ? 'dsItemsOne' : 'dsItemsMany'
  const mod10 = count % 10
  const mod100 = count % 100
  if (mod10 === 1 && mod100 !== 11) return 'dsItemsOne'
  return mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14) ? 'dsItemsFew' : 'dsItemsMany'
}
