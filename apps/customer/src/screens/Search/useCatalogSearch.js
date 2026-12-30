import { useEffect, useState } from 'react'
import { useQuery } from '@apollo/client'
import { SEARCH_CATALOG } from '../../apollo/searchQueries'
import { isTooShort, searchState } from '../../utils/searchText'

export default function useCatalogSearch(text, location) {
  const query = text.trim()
  const [sent, setSent] = useState(query)

  useEffect(() => {
    const id = setTimeout(() => setSent(query), 300)
    return () => clearTimeout(id)
  }, [query])

  const { data, error, loading, refetch } = useQuery(SEARCH_CATALOG, {
    variables: { text: sent, latitude: location?.latitude || null, longitude: location?.longitude || null },
    skip: isTooShort(sent),
    fetchPolicy: 'cache-and-network',
    notifyOnNetworkStatusChange: true
  })
  const found = data?.searchCatalog

  return { state: searchState({ query, sent, loading, error, found }), found, error, refetch }
}
