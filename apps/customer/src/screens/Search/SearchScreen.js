import React, { useState, useEffect, useContext, useMemo } from 'react'
import { View, Animated, ScrollView, StyleSheet } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useQuery, gql } from '@apollo/client'
import { useNavigation } from '@react-navigation/native'
import { useTranslation } from 'react-i18next'
import { restaurantListPreview, topRatedVendorsInfo, recentOrderRestaurantsQuery, mostOrderedRestaurantsQuery } from '../../apollo/queries'
import { LocationContext } from '../../context/Location'
import { getRecentSearches, clearRecentSearches } from '../../utils/recentSearch'
import { Chip, OptionRow, SearchField, SectionHead, Spinner, space, useDastras } from '../../ui/dastras'

import useNetworkStatus from '../../utils/useNetworkStatus'
import ErrorView from '../../components/ErrorView/ErrorView'
import { useRestaurantQueries } from '../../ui/hooks/useRestaurantQueries'
import { logger } from '@dastras/core'
import useCatalogSearch from './useCatalogSearch'
import SearchResults from './SearchResults'
import UserContext from '../../context/User'
import CartButton from '../../components/Cart/CartButton'

const RESTAURANTS = gql`
  ${restaurantListPreview}
`

const TOP_RATED_VENDORS = gql`
  ${topRatedVendorsInfo}
`

const RECENT_ORDER_RESTAURANTS = gql`
  ${recentOrderRestaurantsQuery}
`

const MOST_ORDERED_RESTAURANTS = gql`
  ${mostOrderedRestaurantsQuery}
`

const SearchScreen = () => {
  const { t } = useTranslation()
  const [search, setSearch] = useState('')
  const { location } = useContext(LocationContext)
  const { cartCount } = useContext(UserContext)
  const navigation = useNavigation()
  const { c } = useDastras()
  const catalog = useCatalogSearch(search, location)
  const [recentSearches, setRecentSearches] = useState([])
  const [hasAnimated, setHasAnimated] = useState(false) // Track first render

  // CustomItem component to handle animation
  const CustomItem = ({ index, children }) => {
    const scaleValue = new Animated.Value(0)

    React.useEffect(() => {
      if (!hasAnimated) {
        Animated.timing(scaleValue, {
          toValue: 1,
          delay: index * 40,
          duration: 300, // Set duration for the animation
          useNativeDriver: true
        }).start(() => {
          // Update hasAnimated to true after the first animation
          if (index === restaurants.length - 1) {
            setHasAnimated(true)
          }
        })
      }
    }, [index, hasAnimated])

    return (
      <Animated.View
        style={{
          opacity: scaleValue
        }}
      >
        {children}
      </Animated.View>
    )
  }

  const { data, refetch, loading } = useQuery(RESTAURANTS, {
    variables: {
      longitude: location.longitude || null,
      latitude: location.latitude || null,
      shopType: null,
      ip: null
    },
    fetchPolicy: 'cache-and-network'
  })

  const { data: topRatedData } = useQuery(TOP_RATED_VENDORS, {
    variables: {
      longitude: location.longitude || null,
      latitude: location.latitude || null
    },
    skip: !location.latitude || !location.longitude,
    fetchPolicy: 'cache-and-network'
  })

  const { data: recentOrderData } = useQuery(RECENT_ORDER_RESTAURANTS, {
    variables: {
      longitude: location.longitude || null,
      latitude: location.latitude || null
    },
    skip: !location.latitude || !location.longitude,
    fetchPolicy: 'cache-and-network'
  })

  const { data: mostOrderedData } = useQuery(MOST_ORDERED_RESTAURANTS, {
    variables: {
      longitude: location.longitude || null,
      latitude: location.latitude || null
    },
    fetchPolicy: 'cache-and-network',
    skip: !location.latitude || !location.longitude
  })

  useEffect(() => {
    navigation.setOptions({
      headerShown: false
    })
  }, [navigation])

  useEffect(() => {
    getRecentSearches().then((searches) => setRecentSearches(searches))
  }, [])

  const nearbyRestaurants = data?.nearByRestaurantsPreview?.restaurants || []
  const topRatedRestaurants = topRatedData?.topRatedVendorsPreview || []
  const recentOrderRestaurants = recentOrderData?.recentOrderRestaurantsPreview || []
  const mostOrderedRestaurants = mostOrderedData?.mostOrderedRestaurantsPreview || []
  const { restaurantData: nearByGroceryStores } = useRestaurantQueries('grocery', location, 'grocery')

  // Combine all restaurants and remove duplicates
  const restaurants = useMemo(() => {
    const allRestaurants = [
      ...nearbyRestaurants,
      ...topRatedRestaurants,
      ...recentOrderRestaurants,
      ...mostOrderedRestaurants,
      ...(nearByGroceryStores || [])
    ]

    return allRestaurants.filter((restaurant, index, self) =>
      index === self.findIndex((item) => item._id === restaurant._id)
    )
  }, [
    nearbyRestaurants,
    topRatedRestaurants,
    recentOrderRestaurants,
    mostOrderedRestaurants,
    nearByGroceryStores
  ])

  function getUniqueTags(restaurants) {
    const allTags = new Set()
    restaurants?.forEach((restaurant) => {
      restaurant?.tags.forEach((tag) => allTags.add(tag))
    })
    return Array.from(allTags) // Convert Set back to an array
  }

  const uniqueTags = getUniqueTags(restaurants)

  const { isConnected: connect } = useNetworkStatus()
  if (!connect) return <ErrorView refetchFunctions={[refetch]} />

  const handleTagPress = (tag) => {
    setSearch(tag)
  }

  const handleClearRecentSearches = async() => {
    try {
      await clearRecentSearches()
      setRecentSearches([]) // Update state with empty array
    } catch (error) {
      logger.error('Error clearing searches', error)
    }
  }

  const renderTagsOrSearches = () => {
    if (search) {
      return (
        <View style={ds.searchList}>
          <SearchResults search={search} {...catalog} />
        </View>
      )
    } else if (recentSearches.length > 0) {
      return (
        <View style={ds.recent}>
          <SectionHead title={t('recentSearches')} action={t('clear')} onAction={handleClearRecentSearches} />
          {recentSearches.map((recentSearch, index) => (
            <OptionRow
              key={`${recentSearch}-${index}`}
              icon='clock'
              title={recentSearch}
              hideControl
              onPress={() => handleTagPress(recentSearch)}
            />
          ))}
        </View>
      )
    } else {
      return (
        <View style={ds.tags}>
          {loading && <Spinner size='small' />}
          {!loading && uniqueTags.map((tag, index) => {
            const tagButton = (
              <Chip label={tag} onPress={() => handleTagPress(tag)} />
            )

            if (hasAnimated) {
              return <React.Fragment key={tag}>{tagButton}</React.Fragment>
            }

            return <CustomItem key={tag} index={index}>{tagButton}</CustomItem>
          })}
        </View>
      )
    }
  }

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={[ds.flex, { backgroundColor: c.surface }]}>
      <View style={ds.searchBar}>
        <SearchField
          value={search}
          onChangeText={setSearch}
          placeholder={t('searchCatalogPlaceholder')}
          accessibilityLabel={t('searchCatalogPlaceholder')}
          onClear={search ? () => setSearch('') : undefined}
          clearLabel={t('clear')}
        />
      </View>

      {search
        ? renderTagsOrSearches()
        : <ScrollView
            style={ds.flex}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps='handled'
          >
            {renderTagsOrSearches()}
          </ScrollView>
      }

      {cartCount > 0 && (
        <View style={ds.cartBar}>
          <CartButton />
        </View>
      )}
    </SafeAreaView>
  )
}

const ds = StyleSheet.create({
  flex: { flex: 1 },
  searchBar: { padding: space[4], paddingBottom: space[2] },
  searchList: { flex: 1, paddingHorizontal: space[4], paddingTop: space[2] },
  recent: { padding: space[4], gap: space[2] },
  cartBar: { paddingHorizontal: space[4], paddingVertical: space[2] },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2], padding: space[4] }
})

export default SearchScreen
