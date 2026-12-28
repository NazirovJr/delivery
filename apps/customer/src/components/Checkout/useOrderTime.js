import { useEffect, useRef, useState } from 'react'
import { SCHEDULE_MIN_LEAD_MIN } from '../../utils/schedule'

// The chosen time: a free one (delivery or pickup) or one of the area's runs
export default function useOrderTime(quote) {
  const [scheduledFor, setScheduledFor] = useState(null)
  const [runAt, setRunAt] = useState(null)
  // A time already sent is not re-checked: the server may have the order, and a new time would place a second one
  const sentTime = useRef(null)
  const nextRuns = quote?.available ? quote.nextRuns || [] : []
  const isRun = !!quote?.available && !!quote.runTimes?.length

  useEffect(() => {
    // No quote yet (the address has just changed): keep the time the customer picked
    if (!quote) return
    setRunAt((prev) => (prev && nextRuns.includes(prev) ? prev : nextRuns[0] || null))
  }, [quote])

  const chosen = isRun ? runAt : scheduledFor

  return {
    isRun,
    nextRuns,
    runAt,
    setRunAt,
    scheduledFor,
    setScheduledFor,
    chosen,
    tooSoon: () => !isRun && !!scheduledFor && scheduledFor !== sentTime.current && scheduledFor < Date.now() + SCHEDULE_MIN_LEAD_MIN * 60000,
    // The `scheduledFor` variable; undefined means as soon as possible
    toSend() {
      sentTime.current = scheduledFor
      if (!chosen) return undefined
      return isRun ? runAt : new Date(scheduledFor).toISOString()
    }
  }
}
