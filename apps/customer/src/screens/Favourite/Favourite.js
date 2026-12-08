import { useQuery } from '@apollo/client'
import { useFocusEffect, useNavigation } from '@react-navigation/native'
import gql from 'graphql-tag'
import React, { useContext, useEffect, useLayoutEffect } from 'react'
import { FlatList, Platform, StatusBar, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { FavouriteRestaurant } from '../../apollo/queries'
import { LocationContext } from '../../context/Location'
import Analytics from '../../utils/analytics'
import { useTranslation } from 'react-i18next'
import ErrorView from '../../components/ErrorView/ErrorView'
import NewRestaurantCard from '../../components/Main/RestaurantCard/NewRestaurantCard'
import useNetworkStatus from '../../utils/useNetworkStatus'
import { AppBar, Button, DText, PhotoSlot, Spinner, space, useDastras } from '../../ui/dastras'
import { logger } from '@dastras/core'

const RESTAURANTS = gql`
  ${FavouriteRestaurant}
`

function Favourite() {
  const analytics = Analytics()

  const { t } = useTranslation()
  const navigation = useNavigation()
  const { c, scheme } = useDastras()
  const insets = useSafeAreaInsets()
  const { location } = useContext(LocationContext)
  const { data, refetch, networkStatus, loading, error } = useQuery(
    RESTAURANTS,
    {
      variables: {
        longitude: location.longitude || null,
        latitude: location.latitude || null
      },
      fetchPolicy: 'network-only',
      errorPolicy: 'all'
    }
  )

  useEffect(() => {
    async function Track() {
      await analytics.track(analytics.events.NAVIGATE_TO_FAVOURITES)
    }
    Track()
  }, [])
  useFocusEffect(() => {
    if (Platform.OS === 'android') {
      StatusBar.setBackgroundColor(c.surface)
    }
    StatusBar.setBarStyle(scheme === 'dark' ? 'light-content' : 'dark-content')
  })

  useEffect(() => {
    if (error) {
      logger.error('Error fetching favourite restaurants', error)
    }
  }, [error])

  useLayoutEffect(() => {
    navigation.setOptions({ headerShown: false })
  }, [navigation])

  const { isConnected: connect } = useNetworkStatus()
  if (!connect) return <ErrorView refetchFunctions={[refetch]} />

  const header = <AppBar title={t('titleFavourite')} onBack={() => navigation.goBack()} backLabel={t('dsBack')} />

  if (loading) {
    return (
      <View style={[ds.flex, { backgroundColor: c.surface, paddingTop: insets.top }]}>
        {header}
        <View style={ds.center}><Spinner /></View>
      </View>
    )
  }
  if (error) return <ErrorView />

  const favouriteRestaurants = data?.userFavourite?.filter(item => item !== null) || []
  return (
    <View style={[ds.flex, { backgroundColor: c.surface, paddingTop: insets.top }]}>
      {header}
      <FlatList
        data={favouriteRestaurants}
        keyExtractor={(item) => item._id}
        showsVerticalScrollIndicator={false}
        refreshing={networkStatus === 4}
        onRefresh={() => networkStatus === 7 && refetch()}
        contentContainerStyle={[ds.list, { paddingBottom: Math.max(insets.bottom, space[4]) }]}
        ListEmptyComponent={
          <View style={ds.empty}>
            <PhotoSlot icon='heart' tone='saffron' ratio={1} style={{ width: 88 }} />
            <DText variant='h3'>{t('titleEmptyFav')}</DText>
            <DText variant='body' color='inkMuted' style={{ textAlign: 'center' }}>{t('emptyFavDesc')}</DText>
            <Button variant='primary' size='lg' label={t('emptyFavBtn')} onPress={() => navigation.navigate({ name: 'Main', merge: true, pop: true })} />
          </View>
        }
        renderItem={({ item }) => (
          <NewRestaurantCard
            {...item}
            reviewAverage={item.reviewAverage}
            reviewCount={item.reviewCount}
            isCategories
            fullWidth
            isOpen
            isAvailable
          />
        )}
      />
    </View>
  )
}

const ds = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  list: { padding: space[4], gap: space[3], flexGrow: 1 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space[3], paddingHorizontal: space[4] }
})

export default Favourite
