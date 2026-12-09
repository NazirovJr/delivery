import { fmtDateTimeLong, fmtTime, isOpenAt, parseTimestamp } from '@dastras/core'

const MIN = 60000
const DAY = 24 * 60 * MIN
const DUSHANBE_OFFSET = 5 * 60 * MIN

export const SCHEDULE_MIN_LEAD_MIN = 45
export const SCHEDULE_MAX_DAYS = 7
export const SCHEDULE_STEP_MIN = 15

const dayNumber = (ts) => Math.floor((ts + DUSHANBE_OFFSET) / DAY)

// Delivery slots grouped by Dushanbe calendar day: [{ day, slots: [timestamp] }]. A slot is at least
// 45 minutes ahead, within 7 days and inside the venue's opening hours.
export function buildScheduleSlots(openingTimes, now = Date.now()) {
  const step = SCHEDULE_STEP_MIN * MIN
  const first = Math.ceil((now + SCHEDULE_MIN_LEAD_MIN * MIN) / step) * step
  const last = now + SCHEDULE_MAX_DAYS * DAY
  const days = []
  for (let ts = first; ts < last; ts += step) {
    if (!isOpenAt(openingTimes, ts)) continue
    const day = dayNumber(ts)
    if (!days.length || days[days.length - 1].day !== day) days.push({ day, slots: [] })
    days[days.length - 1].slots.push(ts)
  }
  return days
}

// «сегодня» / «завтра» / «12 дек.» for a day of buildScheduleSlots.
export function formatScheduleDay(day, t, now = Date.now()) {
  const diff = day - dayNumber(now)
  if (diff === 0) return t('dsToday')
  if (diff === 1) return t('dsTomorrow')
  return fmtDateTimeLong(day * DAY - DUSHANBE_OFFSET + 12 * 60 * MIN, { withYear: false }).split(',')[0]
}

// Order placed for a time and not yet handed to couriers.
export const isWaitingScheduled = (order) => !!order?.scheduledFor && !order?.releasedAt

// «сегодня к 15:00» for a delivery run
export function formatRunAt(input, t, now = Date.now()) {
  const date = parseTimestamp(input)
  if (!date) return ''
  return `${formatScheduleDay(dayNumber(date.getTime()), t, now)} ${t('dsByTime', { time: fmtTime(date) })}`
}

// «к 19:30», «завтра к 19:30», «12 дек. к 19:30»
export function formatScheduledAt(input, t, now = Date.now()) {
  const date = parseTimestamp(input)
  if (!date) return ''
  const time = fmtTime(date)
  const day = dayNumber(date.getTime())
  const diff = day - dayNumber(now)
  if (diff === 0) return t('dsByTime', { time })
  if (diff === 1) return t('dsTomorrowByTime', { time })
  return t('dsDateByTime', { date: formatScheduleDay(day, t, now), time })
}
