import { useMemo } from 'react'
import { useQuery } from '@apollo/client'
import gql from 'graphql-tag'
import { useOnReconnect } from '@dastras/core'
import { restaurant } from '../../apollo/queries'
import { dataTimes } from '../../apollo/dataTimes'
import { menuFetchPolicy } from '../../utils/dataTime'

export const RESTAURANT = gql`
  ${restaurant}
`

export default function useRestaurant(id) {
  // Decided when the screen opens: the saved menu shows at once either way
  const fetchPolicy = useMemo(() => menuFetchPolicy(dataTimes.latest([`Restaurant:${id}`])), [id])
  const { data, refetch, networkStatus, loading, error } = useQuery(
    RESTAURANT,
    {
      variables: { id },
      skip: !id,
      fetchPolicy,
      nextFetchPolicy: 'cache-first',
      // Half a restaurant (from a list card) must not pass for its menu
      returnPartialData: false
    }
  )
  // Prices and hours may have changed while there was no internet
  useOnReconnect(() => {
    if (id) refetch().catch(() => {})
  })
  return { data, refetch, networkStatus, loading, error }
}
