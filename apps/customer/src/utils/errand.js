import { formatPrice } from '../ui/dastras'

export const ERRAND_SHOPPING = 'SHOPPING'
export const ERRAND_PARCEL = 'PARCEL'

export const isErrand = (order) => !!order?.kind && order.kind !== 'FOOD'

export const errandTitle = (order, t) => t(order?.kind === ERRAND_PARCEL ? 'errandParcelOrder' : 'errandShopping')

// Status line for an errand; null for other statuses (callers fall back to the usual text).
export const errandStatusText = (order, t) => {
  const parcel = order?.kind === ERRAND_PARCEL
  switch (order?.orderStatus) {
    case 'PENDING': return t('errandStPending')
    case 'ACCEPTED': return t('errandStAccepted')
    case 'ASSIGNED': return t(parcel ? 'errandStAssignedParcel' : 'errandStAssignedShopping')
    case 'PICKED': return t(parcel ? 'errandStPickedParcel' : 'errandStPickedShopping')
    default: return null
  }
}

// Amount line: purchases are unknown until the courier enters the receipt.
export const errandAmountText = (order, t) => {
  const fee = formatPrice(Number(order?.orderAmount) || 0)
  if (order?.purchaseAmount != null && order?.kind === ERRAND_SHOPPING) {
    return t('errandSumDone', { purchase: formatPrice(Number(order.purchaseAmount)), fee, total: formatPrice(Number(order.amountToCollect) || 0) })
  }
  if (order?.kind === ERRAND_PARCEL) return fee
  const base = t('errandSumPending', { fee })
  return order?.errandBudget ? `${base} (${t('errandApprox', { budget: formatPrice(Number(order.errandBudget)) })})` : base
}

// Point chosen on the map screen, handed back to the errand form without route params.
let pickedPoint = null
export const setPickedPoint = (point) => { pickedPoint = point }
export const takePickedPoint = () => { const point = pickedPoint; pickedPoint = null; return point }
