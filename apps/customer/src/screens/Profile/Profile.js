import React, { useContext, useLayoutEffect, useEffect, useMemo, useCallback } from 'react'
import { View, Platform, StatusBar, FlatList, ScrollView, StyleSheet } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'

import gql from 'graphql-tag'
import { FavouriteRestaurant } from '../../apollo/queries'
import { theme } from '../../utils/themeColors'
import UserContext from '../../context/User'
import ThemeContext from '../../ui/ThemeContext/ThemeContext'
import { useFocusEffect, useNavigation } from '@react-navigation/native'
import analytics from '../../utils/analytics'

import { useTranslation } from 'react-i18next'
import { useQuery } from '@apollo/client'
import { LocationContext } from '../../context/Location'
import NewRestaurantCard from '../../components/Main/RestaurantCard/NewRestaurantCard'
import NavRow from '../../components/Profile/NavRow'
import CallUs from '../../components/CallUs/CallUs'
import OrdersContext from '../../context/Orders'
import useHomeRestaurants from '../../ui/hooks/useRestaurantOrderInfo'
import { isOpen, sortRestaurantsByOpenStatus } from '../../utils/customFunctions'

import { Button, DText, SectionHead, Spinner, StatusPill, space, useDastras } from '../../ui/dastras'

const RESTAURANTS = gql`
  ${FavouriteRestaurant}
`

function Profile(props) {
  const Analytics = analytics()
  const navigation = useNavigation()
  const { t, i18n } = useTranslation()
  const { location } = useContext(LocationContext)
  const { c, scheme } = useDastras()

  const { profile, isLoggedIn } = useContext(UserContext)
  const themeContext = useContext(ThemeContext)
  const currentTheme = { isRTL: i18n.dir() === 'rtl', ...theme[themeContext.ThemeValue] }
  const { orders } = useContext(OrdersContext)

  const activeOrders = useMemo(() => {
    const orderStatusActive = ['PENDING', 'PICKED', 'ACCEPTED', 'ASSIGNED']
    return orders.filter((o) => orderStatusActive.includes(o.orderStatus))
  }, [orders])

  const { data, loading, refetch } = useQuery(RESTAURANTS, {
    variables: {
      longitude: location?.longitude || null,
      latitude: location?.latitude || null
    },
    fetchPolicy: 'network-only',
    errorPolicy: 'all',
    skip: !isLoggedIn || !location?.latitude || !location?.longitude
  })
  const { orderLoading, orderData } = useHomeRestaurants()

  const recentOrderRestaurantsData = orderData?.recentOrderRestaurants ?? []

  useFocusEffect(
    useCallback(() => {
      // Only refetch if we're coming back from a screen that might have updated data
      if (!isLoggedIn) return
      const timeoutId = setTimeout(() => {
        refetch()
      }, 100) // Small delay to prevent immediate refetch

      return () => clearTimeout(timeoutId)
    }, [refetch, isLoggedIn])
  )

  useFocusEffect(() => {
    if (Platform.OS === 'android') {
      StatusBar.setBackgroundColor(c.surface)
    }
    StatusBar.setBarStyle(scheme === 'dark' ? 'light-content' : 'dark-content')
  })

  useEffect(() => {
    async function Track() {
      await Analytics.track(Analytics.events.NAVIGATE_TO_PROFILE)
    }
    Track()
  }, [])

  useLayoutEffect(() => {
    props?.navigation.setOptions({ headerShown: false })
  }, [props?.navigation])

  return (
    <SafeAreaView edges={['left', 'right']} style={{ flex: 1, backgroundColor: c.surface }}>
      <ScrollView contentContainerStyle={ds.body} showsVerticalScrollIndicator={false} alwaysBounceVertical={false}>
        <DText variant='h1'>{isLoggedIn ? `${t('Hi')}${profile?.name ? ` ${profile.name}` : ''}!` : t('dsProfile')}</DText>
        {profile?.phone ? <DText variant='bodyLg' color='inkMuted'>{profile.phone}</DText> : null}
        {activeOrders?.length > 0
          ? (
            <View style={ds.pillRow}>
              <StatusPill tone='saffron' icon='scooter' label={t('dsActiveCount', { count: activeOrders.length })} />
            </View>
            )
          : null}

        {!isLoggedIn && (
          <View style={ds.group}>
            <DText variant='body' color='inkMuted'>{t('dsGuestProfile')}</DText>
            <Button variant='primary' size='lg' block label={t('dsSignInByPhone')} onPress={() => navigation.navigate('PhoneNumber', { signIn: true })} />
          </View>
        )}

        {isLoggedIn && <View style={ds.group}>
          <NavRow icon='bag' title={t('OrderHistory')} onPress={() => navigation.navigate('MyOrders')} />
          <NavRow icon='pin' title={t('myAddresses')} onPress={() => navigation.navigate('Addresses')} />
        </View>}

        {loading
          ? <Spinner size='small' />
          : data?.userFavourite?.length >= 1 && (
            <View style={ds.section}>
              <SectionHead title={t('YourFavourites')} action={t('SeeAll')} onAction={() => navigation.navigate('Favourite')} />
              <FlatList
                contentContainerStyle={{ alignItems: 'flex-start' }}
                showsHorizontalScrollIndicator={false}
                horizontal
                data={sortRestaurantsByOpenStatus(data?.userFavourite || [])}
                keyExtractor={(item) => item._id}
                renderItem={({ item }) => (
                  <NewRestaurantCard
                    {...item}
                    reviewAverage={item.reviewAverage}
                    reviewCount={item.reviewCount}
                    isCategories
                    isOpen={isOpen(item)}
                    isAvailable={item.isAvailable ?? true}
                    compact
                  />
                )}
                inverted={!!currentTheme?.isRTL}
              />
            </View>
          )}

        {orderLoading
          ? <Spinner size='small' />
          : recentOrderRestaurantsData?.length >= 1 && (
            <View style={ds.section}>
              <SectionHead title={t('OrderAgain')} />
              <FlatList
                contentContainerStyle={{ alignItems: 'flex-start' }}
                showsHorizontalScrollIndicator={false}
                horizontal
                data={sortRestaurantsByOpenStatus(recentOrderRestaurantsData || [])}
                keyExtractor={(item) => item._id}
                renderItem={({ item }) => <NewRestaurantCard {...item} isOpen={isOpen(item)} compact />}
                inverted={!!currentTheme?.isRTL}
              />
            </View>
          )}

        <View style={[ds.group, ds.section]}>
          <NavRow icon='chat' title={t('help')} onPress={() => navigation.navigate('Help')} />
          <NavRow icon='sliders' title={t('titleSettings')} onPress={() => navigation.navigate('Settings')} />
          {isLoggedIn && <NavRow icon='user' title={t('Account')} onPress={() => navigation.navigate('Account')} />}
        </View>
        <CallUs style={ds.group} />
      </ScrollView>
    </SafeAreaView>
  )
}

const ds = StyleSheet.create({
  body: { padding: space[4], paddingBottom: space[10] },
  pillRow: { flexDirection: 'row', marginTop: space[3] },
  group: { gap: space[2], marginTop: space[4] },
  section: { marginTop: space[6] }
})

export default Profile
