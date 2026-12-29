import { formatPrice } from '../ui/dastras'
import { cashDue, paidByTransfer } from './payment'

export const ERRAND_SHOPPING = 'SHOPPING'
export const ERRAND_PARCEL = 'PARCEL'

export const isErrand = (order) => !!order?.kind && order.kind !== 'FOOD'

export const errandTitle = (order, t) => t(order?.kind === ERRAND_PARCEL ? 'errandParcelOrder' : 'errandShopping')

// Amount line: purchases are unknown until the courier enters the receipt.
export const errandAmountText = (order, t) => {
  const fee = formatPrice(Number(order?.orderAmount) || 0)
  if (order?.purchaseAmount != null && order?.kind === ERRAND_SHOPPING) {
    const paid = paidByTransfer(order)
    return t(paid ? 'errandSumPaid' : 'errandSumDone', { purchase: formatPrice(Number(order.purchaseAmount)), fee, total: formatPrice(paid ? cashDue(order) : Number(order.amountToCollect) || 0) })
  }
  if (order?.kind === ERRAND_PARCEL) return t('errandFee', { fee })
  const base = t('errandSumPending', { fee })
  return order?.errandBudget ? `${base} (${t('errandApprox', { budget: formatPrice(Number(order.errandBudget)) })})` : base
}

// Point chosen on the map screen, handed back to the errand form without route params.
let pickedPoint = null
export const setPickedPoint = (point) => { pickedPoint = point }
export const takePickedPoint = () => { const point = pickedPoint; pickedPoint = null; return point }
