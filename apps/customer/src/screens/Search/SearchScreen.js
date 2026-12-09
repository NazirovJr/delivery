import React, { useState, useEffect, useContext, useMemo } from 'react'
import { View, RefreshControl, Animated, ScrollView, StyleSheet } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useQuery, gql } from '@apollo/client'
import { useNavigation } from '@react-navigation/native'
import { useTranslation } from 'react-i18next'
import { restaurantListPreview, topRatedVendorsInfo, recentOrderRestaurantsQuery, mostOrderedRestaurantsQuery } from '../../apollo/queries'
import { LocationContext } from '../../context/Location'
import { getRecentSearches, clearRecentSearches } from '../../utils/recentSearch'
import NewRestaurantCard from '../../components/Main/RestaurantCard/NewRestaurantCard'
import { isOpen, sortRestaurantsByOpenStatus } from '../../utils/customFunctions'
import { Chip, DText, OptionRow, SearchField, SectionHead, Spinner, space, useDastras } from '../../ui/dastras'

import useNetworkStatus from '../../utils/useNetworkStatus'
import ErrorView from '../../components/ErrorView/ErrorView'
import { useRestaurantQueries } from '../../ui/hooks/useRestaurantQueries'
import { logger } from '@dastras/core'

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
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const { location } = useContext(LocationContext)
  const navigation = useNavigation()
  const { c } = useDastras()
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

  const { data, refetch, networkStatus, loading } = useQuery(RESTAURANTS, {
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

  useEffect(() => {
    const trimmedSearch = search.trim()
    const timeoutId = setTimeout(() => {
      setDebouncedSearch(trimmedSearch)
    }, 250)

    return () => clearTimeout(timeoutId)
  }, [search])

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

  const filteredRestaurants = useMemo(() => {
    if (!debouncedSearch) return []

    const normalizedSearch = debouncedSearch.toLowerCase()
    const nameMatches = []
    const secondaryMatches = []

    restaurants.forEach((restaurant) => {
      const restaurantName = restaurant?.name?.toLowerCase?.() || ''
      const cuisines = restaurant?.cuisines || []
      const tags = restaurant?.tags || []
      const keywords = restaurant?.keywords || []
      const matchesName = restaurantName.includes(normalizedSearch)
      const matchesCuisine = cuisines.some((cuisine) =>
        cuisine?.toLowerCase?.().includes(normalizedSearch)
      )
      const matchesTag = tags.some((tag) =>
        tag?.toLowerCase?.().includes(normalizedSearch)
      )
      const matchesKeyword = keywords.some((keyword) =>
        keyword?.toLowerCase?.().includes(normalizedSearch)
      )

      if (matchesName) {
        nameMatches.push(restaurant)
        return
      }

      if (matchesCuisine || matchesTag || matchesKeyword) {
        secondaryMatches.push(restaurant)
      }
    })

    return [...nameMatches, ...secondaryMatches]
  }, [debouncedSearch, restaurants])

  function getUniqueTags(restaurants) {
    const allTags = new Set()
    restaurants?.forEach((restaurant) => {
      restaurant?.tags.forEach((tag) => allTags.add(tag))
    })
    return Array.from(allTags) // Convert Set back to an array
  }

  const uniqueTags = getUniqueTags(restaurants)

  const { isConnected: connect } = useNetworkStatus()
  if (!connect) return <ErrorView />

  const emptyView = () => {
    return (
      <View style={[ds.emptyBox, { backgroundColor: c.surfaceRaised, borderColor: c.line }]}>
        <DText variant='body' color='inkMuted' align='center'>{t('noResults')}</DText>
      </View>
    )
    // }
  }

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
          <Animated.FlatList
            contentContainerStyle={{
              gap: 16,
              paddingBottom: space[6]
            }}
            showsVerticalScrollIndicator={false}
            ListEmptyComponent={emptyView()}
            keyExtractor={(item, index) => index.toString()}
            refreshControl={
              <RefreshControl
                colors={[c.saffron]}
                refreshing={networkStatus === 4}
                onRefresh={() => {
                  if (networkStatus === 7) {
                    refetch()
                  }
                }}
              />
            }
            data={sortRestaurantsByOpenStatus(filteredRestaurants)}
            renderItem={({ item }) => {
              const restaurantOpen = isOpen(item)
              return <NewRestaurantCard {...item} isSearch={search} fullWidth isOpen={restaurantOpen} />
            }}
          />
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
          placeholder={t('searchRestaurant')}
          accessibilityLabel={t('searchRestaurant')}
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
    </SafeAreaView>
  )
}

const ds = StyleSheet.create({
  flex: { flex: 1 },
  searchBar: { padding: space[4], paddingBottom: space[2] },
  searchList: { flex: 1, paddingHorizontal: space[4], paddingTop: space[2] },
  recent: { padding: space[4], gap: space[2] },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2], padding: space[4] },
  emptyBox: { minHeight: 120, alignItems: 'center', justifyContent: 'center', padding: space[4], borderRadius: 16, borderWidth: 1 }
})

export default SearchScreen
