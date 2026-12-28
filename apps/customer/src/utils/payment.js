// What is still paid in cash once a transfer to the company is marked, and what to say about it.

const DONE = ['DELIVERED', 'COMPLETED']
const CANCELLED = ['CANCELLED', 'CANCELLEDBYREST']

export const paidByTransfer = (order) => ['PENDING', 'CONFIRMED'].includes(order?.transferStatus)

export const cashDue = (order) => {
  if (order?.cashDue != null) return Number(order.cashDue)
  // The server rule, for an order saved without the field: a transfer never covers the courier's purchase
  if (paidByTransfer(order)) return Number(order.purchaseAmount) || 0
  return Number(order?.amountToCollect ?? order?.orderAmount) || 0
}

// Offered once: never after a mark (checked, confirmed or rejected), for a merchant's own delivery or for pickup.
export const canTransfer = (order) =>
  !!order && !order.transferStatus && order.paymentStatus !== 'PAID' && !order.ownDelivery && !order.isPickedUp &&
  !DONE.includes(order.orderStatus) && !CANCELLED.includes(order.orderStatus)

// { icon, tone, lines: [[key, sum?]] } for the payment section, or null.
export const transferNotice = (order) => {
  const status = order?.transferStatus
  if (!status) return null
  const done = DONE.includes(order.orderStatus)
  const cancelled = CANCELLED.includes(order.orderStatus)
  const shopping = order.kind === 'SHOPPING'
  const unpriced = shopping && order.purchaseAmount == null

  if (status === 'REJECTED') {
    if (cancelled) return null
    const line = done ? ['dsTransferRejectedDone'] : unpriced ? ['dsTransferRejected'] : ['dsTransferRejectedSum', cashDue(order)]
    return { icon: 'cash', tone: 'danger', lines: [line] }
  }

  const pending = status === 'PENDING'
  const look = pending ? { icon: 'clock', tone: 'blue' } : { icon: 'check', tone: 'blue' }
  if (cancelled) return { ...look, lines: [[pending ? 'dsTransferChecking' : 'dsTransferConfirmed']] }
  if (!shopping) return { ...look, lines: [[pending ? 'dsTransferPending' : 'dsTransferConfirmed']] }

  const lines = [[pending ? 'dsTransferPendingFee' : 'dsTransferConfirmedFee']]
  if (!done) lines.push(unpriced ? ['dsCashPurchases'] : ['dsCashPurchasesSum', cashDue(order)])
  return { ...look, lines }
}
