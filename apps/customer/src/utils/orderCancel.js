import { isErrand } from './errand'
import { isWaitingScheduled } from './schedule'

const CANCELLED = ['CANCELLED', 'CANCELLEDBYREST']

export const isCancelledOrder = (order) => CANCELLED.includes(order?.orderStatus)

const placeWord = (order) => {
  const type = order?.restaurant?.shopType
  return !type ? 'Place' : type === 'restaurant' ? 'Cafe' : 'Shop'
}

// The rule of the server's customer_cancel.
export const canCancel = (order) =>
  order?.orderStatus === 'PENDING' || (order?.orderStatus === 'ACCEPTED' && isWaitingScheduled(order))

// The note above the call button once the app can no longer cancel; null before that and after the end.
export const lateCancelKey = (order) => {
  if (!['ACCEPTED', 'ASSIGNED', 'PICKED'].includes(order?.orderStatus) || canCancel(order)) return null
  if (isErrand(order)) return 'dsCancelLateErrand'
  return `dsCancelLate${order.orderStatus === 'PICKED' ? 'OnWay' : order.readyAt ? 'Ready' : placeWord(order)}`
}

const REASONS = {
  NO_PRODUCTS: () => 'dsReasonNoProducts',
  TOO_BUSY: () => 'dsReasonTooBusy',
  CLOSING: (order) => `dsReasonClosing${placeWord(order)}`,
  CLOSED: (order) => `dsReasonClosed${placeWord(order)}`,
  CUSTOMER_REQUEST: () => 'dsReasonYourRequest'
}

// These say nothing beyond the screen title.
const SILENT = ['CANCELLED_BY_CUSTOMER', 'OTHER']

// The line about the reason: a translated code, else the merchant's own words in quotes.
export const cancelReason = (order, t) => {
  if (!isCancelledOrder(order) || SILENT.includes(order.reasonCode)) return null
  const key = REASONS[order.reasonCode]?.(order)
  const reason = key ? t(key) : order.reason?.trim() && `«${order.reason.trim()}»`
  return reason ? t('dsCancelReason', { reason }) : null
}

// Cash is the only way to pay; a transfer already sent or a courier's purchase means money may be involved.
export const nothingToPay = (order) =>
  isCancelledOrder(order) && order.paymentMethod === 'COD' && !(Number(order.paidAmount) > 0) &&
  !(Number(order.purchaseAmount) > 0) && !['PENDING', 'CONFIRMED'].includes(order.transferStatus)

// Params of the merchant list of the same type, with the refusing merchant moved off the top; null for errands.
export const elsewhereParams = (order) => {
  if (!isCancelledOrder(order) || isErrand(order)) return null
  const type = order.restaurant?.shopType
  if (type !== 'restaurant' && type !== 'grocery') return null
  return {
    selectedType: type,
    queryType: type,
    shopType: type,
    menuTitle: type === 'restaurant' ? 'dsCatFood' : 'dsCatGrocery',
    collection: null,
    isShopType: false,
    notFirst: order.restaurant._id
  }
}

export const moveToEnd = (list, id) =>
  id ? [...list.filter((item) => item?._id !== id), ...list.filter((item) => item?._id === id)] : list
