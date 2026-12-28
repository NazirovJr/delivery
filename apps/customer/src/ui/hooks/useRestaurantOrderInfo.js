import { useQuery } from '@apollo/client'
import { useContext, useMemo } from 'react'
import { recentOrderRestaurantsQuery } from '../../apollo/queries'
import { LocationContext } from '../../context/Location'
import UserContext from '../../context/User'

export default function useHomeRestaurants() {
  const { location } = useContext(LocationContext)
  const { isLoggedIn } = useContext(UserContext)
  const locationVariables = useMemo(() => ({
    latitude: location?.latitude,
    longitude: location?.longitude
  }), [location?.latitude, location?.longitude])

  const recentOrderRestaurants = useQuery(recentOrderRestaurantsQuery, {
    variables: locationVariables,
    skip: !isLoggedIn,
    fetchPolicy: 'cache-and-network'
  })

  return {
    orderLoading: recentOrderRestaurants.loading,
    orderData: {
      recentOrderRestaurants: recentOrderRestaurants.data?.recentOrderRestaurantsPreview
    }
  }
}
