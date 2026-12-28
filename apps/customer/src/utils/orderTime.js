import { fmtDayMonth, fmtTime, isToday, parseTimestamp } from '@dastras/core'
import { formatScheduledAt, isWaitingScheduled } from './schedule'

const MIN = 60000
const DAY = 24 * 60 * MIN
const TIMED = ['ACCEPTED', 'ASSIGNED', 'PICKED']

const ms = (value) => parseTimestamp(value)?.getTime() ?? null

// When the order comes, from the server's estimate only: { from, to }, { readyBy }, { late: true } or null.
export function orderTime(order, { now = Date.now(), eta = order?.eta } = {}) {
  if (!TIMED.includes(order?.orderStatus) || isWaitingScheduled(order) || order.arrivedAt) return null
  const arrival = ms(eta?.estimatedArrivalAt) ?? ms(order.completionTime)

  if (order.isPickedUp) {
    if (order.readyAt || order.orderStatus === 'PICKED' || !arrival) return null
    return now > arrival ? { late: true } : { readyBy: arrival }
  }

  // Same window as the server: 5 minutes before the estimate, 10 after
  const from = ms(eta?.windowStartAt) ?? (arrival && arrival - 5 * MIN)
  const to = ms(eta?.windowEndAt) ?? (arrival && arrival + 10 * MIN)
  if (!from || !to) return null
  return now > to ? { late: true } : { from, to }
}

// '' for today, else «завтра» or «31.12»
const dayWord = (at, t, now) => {
  if (isToday(at, now)) return ''
  return isToday(at, now + DAY) ? t('dsTomorrow').toLowerCase() : fmtDayMonth(at)
}

// The line under the status: { text, late } or null.
export function orderTimeLine(order, t, { now = Date.now(), eta } = {}) {
  // Not confirmed yet: repeat only the time the customer asked for
  if (order?.orderStatus === 'PENDING' && order.scheduledFor) {
    return { text: t(order.isPickedUp ? 'dsEtaReadyWhen' : 'dsDeliverWhen', { when: formatScheduledAt(order.scheduledFor, t, now) }) }
  }
  const time = orderTime(order, { now, eta: eta || order?.eta })
  if (!time) return null
  if (time.late) return { text: t('dsEtaLate'), late: true }
  const at = time.readyBy ?? time.from
  const day = dayWord(at, t, now)
  if (time.readyBy) return { text: t(day ? 'dsEtaReadyDay' : 'dsEtaReady', { day, time: fmtTime(at) }) }
  return { text: t(day ? 'dsEtaWindowDay' : 'dsEtaWindow', { day, from: fmtTime(time.from), to: fmtTime(time.to) }) }
}
