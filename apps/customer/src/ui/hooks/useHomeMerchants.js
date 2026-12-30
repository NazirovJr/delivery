import { useEffect, useMemo, useRef, useState } from 'react'
import { useQuery } from '@apollo/client'
import { mostOrderedRestaurantsQuery } from '../../apollo/queries'
import { sortRestaurantsByOpenStatus } from '../../utils/customFunctions'

// Transient network failures are retried silently this many times before the error screen.
const MAX_AUTO_RETRIES = 3

// Every merchant around the address, most ordered first, the closed ones last.
export default function useHomeMerchants(location) {
  const latitude = location?.latitude
  const longitude = location?.longitude
  const { data, error, refetch } = useQuery(mostOrderedRestaurantsQuery, {
    variables: { latitude, longitude, page: 1, limit: 30 },
    skip: !latitude || !longitude,
    fetchPolicy: 'cache-and-network'
  })

  // No HTTP status: the request was interrupted, e.g. while the address was being switched
  const transient = !!error?.networkError && !error.networkError.statusCode && !(error.graphQLErrors?.length > 0)
  const retries = useRef(0)
  const [exhausted, setExhausted] = useState(false)

  useEffect(() => {
    retries.current = 0
    setExhausted(false)
  }, [latitude, longitude])

  useEffect(() => {
    if (!error) {
      retries.current = 0
      setExhausted(false)
      return
    }
    if (!transient) return
    if (retries.current >= MAX_AUTO_RETRIES) {
      setExhausted(true)
      return
    }
    const timer = setTimeout(() => {
      retries.current += 1
      refetch().catch(() => {})
    }, 800)
    return () => clearTimeout(timer)
  }, [error, transient, exhausted, refetch])

  const merchants = data?.mostOrderedRestaurantsPreview
  const sorted = useMemo(() => sortRestaurantsByOpenStatus(merchants || []), [merchants])

  return {
    merchants: merchants ? sorted : null,
    error,
    failed: !!error && !data && (!transient || exhausted),
    refetch
  }
}
