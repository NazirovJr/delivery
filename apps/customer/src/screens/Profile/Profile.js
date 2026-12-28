import React, { useState, useContext, useLayoutEffect, useEffect, useMemo, useCallback } from 'react'
import { View, Platform, StatusBar, FlatList, ScrollView, StyleSheet } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'

import gql from 'graphql-tag'
import { FavouriteRestaurant } from '../../apollo/queries'
import ChangePassword from './ChangePassword'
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
import LogoutModal from '../../components/Sidebar/LogoutModal/LogoutModal'
import { FlashMessage } from '../../ui/FlashMessage/FlashMessage'
import OrdersContext from '../../context/Orders'
import useHomeRestaurants from '../../ui/hooks/useRestaurantOrderInfo'
import { isOpen, sortRestaurantsByOpenStatus } from '../../utils/customFunctions'

import useNetworkStatus from '../../utils/useNetworkStatus'
import ErrorView from '../../components/ErrorView/ErrorView'
import { Button, DText, SectionHead, Spinner, StatusPill, space, useDastras } from '../../ui/dastras'
import { logger } from '@dastras/core'

const RESTAURANTS = gql`
  ${FavouriteRestaurant}
`

function Profile(props) {
  const Analytics = analytics()
  const navigation = useNavigation()
  const { t, i18n } = useTranslation()
  const [toggleView, setToggleView] = useState(true)
  const [modelVisible, setModalVisible] = useState(false)
  const [showPass, setShowPass] = useState(false)
  const [logoutVisible, setLogoutVisible] = useState(false)
  const { location } = useContext(LocationContext)
  const { c, scheme } = useDastras()

  const { profile, logout } = useContext(UserContext)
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
    skip: !location?.latitude || !location?.longitude
  })
  const { orderLoading, orderData } = useHomeRestaurants()

  const recentOrderRestaurantsData = orderData?.recentOrderRestaurants ?? []

  useFocusEffect(
    useCallback(() => {
      // Only refetch if we're coming back from a screen that might have updated data
      const timeoutId = setTimeout(() => {
        refetch()
      }, 100) // Small delay to prevent immediate refetch

      return () => clearTimeout(timeoutId)
    }, [refetch])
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
    props?.navigation.setOptions({
      headerRight: null,
      headerLeft: null,
      headerTitleAlign: 'center',
      headerShown: false,
      headerTitleStyle: {
        color: currentTheme.newFontcolor
      },
      headerStyle: {
        backgroundColor: currentTheme.newHeaderbg,
        elevation: 0,
        shadowOpacity: 0
      },
      passChecker: showPass,
      closeIcon: toggleView,
      closeModal: setToggleView,
      modalSetter: setModalVisible,
      passwordButton: setShowPass
    })
  }, [props?.navigation, showPass, toggleView, themeContext.ThemeValue])

  const handleLogout = async() => {
    setLogoutVisible(false)
    try {
      await Analytics.track(Analytics.events.USER_LOGGED_OUT)
      await Analytics.identify(null, null)
      // logout() clears the token; the auth-gated navigator remounts to guest Discovery.
      await logout()
      FlashMessage({ message: t('logoutMessage') })
    } catch (error) {
      logger.error('Error during logout', error)
    }
  }

  const { isConnected: connect } = useNetworkStatus()
  if (!connect && !profile) return <ErrorView refetchFunctions={[refetch]} />
  return (
    <SafeAreaView edges={['left', 'right']} style={{ flex: 1, backgroundColor: c.surface }}>
      <ChangePassword
        modalVisible={modelVisible}
        hideModal={() => {
          setModalVisible(false)
        }}
      />
      <ScrollView contentContainerStyle={ds.body} showsVerticalScrollIndicator={false} alwaysBounceVertical={false}>
        <DText variant='h1'>{`${t('Hi')}${profile?.name ? ` ${profile.name}` : ''}!`}</DText>
        {profile?.phone ? <DText variant='bodyLg' color='inkMuted'>{profile.phone}</DText> : null}
        {activeOrders?.length > 0
          ? (
            <View style={ds.pillRow}>
              <StatusPill tone='saffron' icon='scooter' label={t('dsActiveCount', { count: activeOrders.length })} />
            </View>
            )
          : null}

        <View style={ds.group}>
          <NavRow icon='bag' title={t('OrderHistory')} onPress={() => navigation.navigate('MyOrders')} />
          <NavRow icon='pin' title={t('myAddresses')} onPress={() => navigation.navigate('Addresses')} />
        </View>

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

        <View style={ds.section}>
          <SectionHead title={t('QuickLinks')} />
          <View style={ds.group}>
            <NavRow icon='chat' title={t('CustomerSupport')} onPress={() => navigation.navigate('CustomerSupport')} />
            <NavRow icon='document' title={t('cmpMine')} onPress={() => navigation.navigate('MyComplaints')} />
            <NavRow icon='document' title={t('titleFAQ')} onPress={() => navigation.navigate('Help')} />
          </View>
          <CallUs style={ds.group} />
        </View>

        <View style={ds.section}>
          <SectionHead title={t('titleSettings')} />
          <View style={ds.group}>
            <NavRow icon='user' title={t('Account')} onPress={() => navigation.navigate('Account')} />
            <NavRow icon='sliders' title={t('titleSettings')} onPress={() => navigation.navigate('Settings')} />
          </View>
        </View>

        <View style={ds.section}>
          <Button variant='danger' block label={t('dsRSignOut')} onPress={() => setLogoutVisible(true)} />
        </View>
      </ScrollView>
      <LogoutModal visible={logoutVisible} onCancel={() => setLogoutVisible(false)} onLogout={handleLogout} showCrossButton />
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
