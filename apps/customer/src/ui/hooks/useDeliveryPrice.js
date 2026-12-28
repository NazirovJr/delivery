import { useContext, useEffect, useMemo, useState } from 'react'
import { useQuery } from '@apollo/client'
import gql from 'graphql-tag'
import { useOnReconnect } from '@dastras/core'
import { DELIVERY_QUOTE } from '../../apollo/queries'
import ConfigurationContext from '../../context/Configuration'
import { LocationContext } from '../../context/Location'
import { calculateDistance } from '../../utils/customFunctions'
import { estimateDelivery, resolveDelivery } from '../../utils/orderPricing'

const QUOTE = gql`
  ${DELIVERY_QUOTE}
`
// A hanging request must not block ordering
const QUOTE_WAIT_MS = 8000

const coordinate = (value) => (value === null || value === undefined || value === '' ? NaN : Number(value))

// Delivery for a merchant to the current place: the server quote, else a local estimate (see resolveDelivery).
export default function useDeliveryPrice(restaurantId, restaurant, { pickup = false } = {}) {
  const configuration = useContext(ConfigurationContext)
  const { location } = useContext(LocationContext)
  const latitude = coordinate(location?.latitude)
  const longitude = coordinate(location?.longitude)
  const hasPlace = Number.isFinite(latitude) && Number.isFinite(longitude) && !!(latitude || longitude)
  // The same rule the checkout uses before it asks for an address
  const placeChosen = hasPlace && !!(location?._id || configuration?.enableCustomerDemoMode)

  const skip = pickup || !restaurantId || !hasPlace
  const { data, loading, error, refetch } = useQuery(QUOTE, {
    variables: { restaurant: restaurantId, latitude, longitude },
    skip,
    fetchPolicy: 'cache-and-network'
  })
  useOnReconnect(() => {
    if (!skip) refetch().catch(() => {})
  })
  const quote = pickup ? null : data?.deliveryQuote
  const waiting = loading && !quote

  const [timedOut, setTimedOut] = useState(false)
  useEffect(() => {
    setTimedOut(false)
    if (!waiting) return
    const timer = setTimeout(() => setTimedOut(true), QUOTE_WAIT_MS)
    return () => clearTimeout(timer)
  }, [waiting, restaurantId, latitude, longitude])

  const delivery = useMemo(() => {
    const [fromLon, fromLat] = restaurant?.location?.coordinates ?? []
    const distance = hasPlace && fromLat != null && fromLon != null ? calculateDistance(Number(fromLat), Number(fromLon), latitude, longitude) : null
    // _id: the settings came from the server, not from the built-in fallback
    const estimate = configuration?._id && restaurant
      ? estimateDelivery({ ...configuration, ownDelivery: restaurant.ownDelivery, distance })
      : null
    return resolveDelivery({ pickup, placeChosen, quote, loading: waiting && !timedOut, failed: !!error, estimate })
  }, [pickup, placeChosen, quote, waiting, timedOut, error, configuration, restaurant, hasPlace, latitude, longitude])

  return { delivery, quote }
}
