import { isWaitingScheduled } from './schedule'

// What the customer reads about an order: translation keys only, from what the server really knows.

const step = (label, icon) => ({ label, icon })
const SENT = step('dsStepSent', 'check')
const COOKING = step('dsStCooking', 'bowl')
const ON_WAY = step('dsROnWay', 'scooter')
const DELIVERED = step('dsRDelivered', 'pin')

const STEPS = {
  delivery: [SENT, COOKING, ON_WAY, DELIVERED],
  pickup: [SENT, COOKING, step('dsLiveReady', 'bag'), step('dsStepPickedUp', 'check')],
  shopping: [step('dsStFindCourier', 'user'), step('dsStShopping', 'basket'), ON_WAY, DELIVERED],
  parcel: [step('dsStFindCourier', 'user'), step('dsStToParcel', 'parcel'), ON_WAY, DELIVERED]
}

const LOCATION_MAX_AGE = 90 * 1000

const placeWord = (order) => {
  const type = order?.restaurant?.shopType
  return !type ? 'Place' : type === 'restaurant' ? 'Cafe' : 'Shop'
}

const flowOf = (order) => {
  if (order?.kind === 'PARCEL') return 'parcel'
  if (order?.kind === 'SHOPPING') return 'shopping'
  return order?.isPickedUp ? 'pickup' : 'delivery'
}

// The server has already told the office that nobody takes the order.
const searchHint = (order) => (order.courierSearchLong ? { hint: 'dsStFindCourierLong' } : undefined)

// `riderLocation` is passed only where the courier is tracked (null = no position yet).
export function orderStatus(order, { now = Date.now(), riderLocation } = {}) {
  const flow = flowOf(order)
  const errand = flow === 'parcel' || flow === 'shopping'
  const steps = STEPS[flow]
  const status = order?.orderStatus
  const result = (title, index, extra) => ({ title, step: index, steps, ...extra })

  if (status === 'CANCELLEDBYREST') return result(errand ? 'dsStRefusedErrand' : `dsStRefused${placeWord(order)}`, 0, { pill: 'dsRCancelled' })
  if (status === 'CANCELLED') return result(order.reasonCode === 'CANCELLED_BY_CUSTOMER' ? 'dsStCancelledByYou' : 'dsRCancelled', 0, { pill: 'dsRCancelled' })
  if (status === 'DELIVERED' || status === 'COMPLETED') {
    return flow === 'pickup'
      ? result('dsStPickedUp', steps.length, { pill: 'dsStepPickedUp' })
      : result('dsStDelivered', steps.length, { pill: 'dsRDelivered' })
  }
  if (status === 'PENDING') return result(errand ? 'dsStErrandSent' : `dsStWait${placeWord(order)}`, 0)

  const scheduled = status === 'ACCEPTED' && isWaitingScheduled(order)

  if (errand) {
    if (status === 'PICKED') {
      if (order.arrivedAt) return result('dsCourierArrived', 2)
      return result(flow === 'parcel' ? 'dsStParcelOnWay' : 'dsStOnWay', 2)
    }
    if (status === 'ASSIGNED') return result(flow === 'parcel' ? 'dsStToParcel' : 'dsStShopping', 1)
    if (scheduled) return result('dsDeliverWhen', 0, { at: order.scheduledFor })
    return result('dsStFindCourier', 0, searchHint(order))
  }

  if (flow === 'pickup') {
    if (order.readyAt || status === 'PICKED') return result('dsLiveReady', 2)
    if (scheduled) return result('dsStScheduled', 1, { at: order.scheduledFor })
    return result('dsStCooking', 1)
  }

  if (status === 'PICKED') {
    if (order.arrivedAt) return result('dsCourierArrived', 2)
    if (order.ownDelivery || riderLocation === undefined) return result('dsStOnWay', 2)
    const seen = riderLocation?.recordedAt
    if (seen && now - new Date(seen).getTime() <= LOCATION_MAX_AGE) return result('dsStOnWay', 2)
    return result('dsStOnWay', 2, seen ? { hint: 'dsTrkLocStaleAt', hintAt: seen } : { hint: 'dsTrkLocStale' })
  }
  if (status === 'ASSIGNED') {
    const place = placeWord(order)
    return result(`dsStTo${place}`, 1, order.readyAt ? { hint: 'dsStReadyHint' } : undefined)
  }
  if (status !== 'ACCEPTED') return result('dsTrkInactive', 0)
  if (scheduled) return result('dsStScheduled', 1, { at: order.scheduledFor })
  if (order.ownDelivery) return result(order.readyAt ? 'dsStReady' : 'dsStCooking', 1)

  // preparationTime is the time the merchant promised; readyAt is the merchant's "ready" button
  const promised = order.preparationTime ? new Date(order.preparationTime).getTime() : null
  if (order.readyAt || (promised && now >= promised)) {
    return result('dsStFindCourier', 1, searchHint(order) ?? (order.readyAt ? { hint: 'dsStReady' } : undefined))
  }
  return result('dsStCookingFindCourier', 1, searchHint(order))
}
