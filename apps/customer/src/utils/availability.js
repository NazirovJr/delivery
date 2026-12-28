import { fmtDayMonth, fmtTime, isToday, nextOpening } from '@dastras/core'

const DAY = 24 * 60 * 60 * 1000

// «Закрыто, откроется в 09:00», «…завтра в 09:00», «…31.12 в 09:00»; a merchant that paused itself has no time to promise
export function closedText(restaurant, t, now = Date.now()) {
  if (restaurant?.isAvailable === false) return t('closedPaused')
  const at = nextOpening(restaurant?.openingTimes, now)
  if (!at) return t('dsClosed')
  const time = fmtTime(at)
  if (isToday(at, now)) return t('closedOpensAt', { time })
  return t('closedOpensOn', { day: isToday(at, now + DAY) ? t('dsTomorrow').toLowerCase() : fmtDayMonth(at), time })
}

export const isSoldOut = (food) =>
  !!food?.isOutOfStock || (!!food?.variations?.length && food.variations.every((variation) => variation.isOutOfStock))

// Lines the server would refuse: sold out today (soldOut: titles) or gone from the menu; `keep` is the cart without them
export function checkCart(cart = [], populated = []) {
  const lines = new Map(populated.map((line) => [line.key, line]))
  return {
    soldOut: populated.filter((line) => line.soldOut).map((line) => line.title),
    gone: cart.filter((item) => !lines.has(item.key)).length,
    keep: cart.filter((item) => lines.has(item.key) && !lines.get(item.key).soldOut)
  }
}
