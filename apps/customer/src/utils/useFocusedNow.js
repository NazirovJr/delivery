import { useCallback, useState } from 'react'
import { useFocusEffect } from '@react-navigation/native'

// The current time, refreshed while the screen is focused: status and time lines age on their own.
export default function useFocusedNow(period = 30000) {
  const [now, setNow] = useState(Date.now)
  useFocusEffect(
    useCallback(() => {
      setNow(Date.now())
      const timer = setInterval(() => setNow(Date.now()), period)
      return () => clearInterval(timer)
    }, [period])
  )
  return now
}
