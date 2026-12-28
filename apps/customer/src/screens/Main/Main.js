/* eslint-disable react/display-name */
import React, { useRef, useContext, useState, useEffect, useCallback, useMemo } from 'react'
import { View, StyleSheet, StatusBar, Platform, FlatList, RefreshControl, InteractionManager } from 'react-native'
import { useMutation, useQuery, gql } from '@apollo/client'
import UserContext from '../../context/User'
import OrdersContext from '../../context/Orders'
import { getBanners, RestaurantCuisines } from '../../apollo/queries'
import { selectAddress } from '../../apollo/mutations'
import styles from './styles'
import { useNavigation, useFocusEffect } from '@react-navigation/native'
import ThemeContext from '../../ui/ThemeContext/ThemeContext'
import { theme } from '../../utils/themeColors'
import HomeHeader from '../../components/Main/HomeHeader/HomeHeader'
import FloatingCartBar from '../../components/Main/FloatingCartBar/FloatingCartBar'
import { Button, DText, Spinner, space, useDastras } from '../../ui/dastras'
import { LocationContext } from '../../context/Location'
import ConfigurationContext from '../../context/Configuration'
import analytics from '../../utils/analytics'
import { useTranslation } from 'react-i18next'
import MainRestaurantCard from '../../components/Main/MainRestaurantCard/MainRestaurantCard'
import CustomHomeIcon from '../../assets/SVG/imageComponents/CustomHomeIcon'
import CustomOtherIcon from '../../assets/SVG/imageComponents/CustomOtherIcon'
import CustomWorkIcon from '../../assets/SVG/imageComponents/CustomWorkIcon'
import useHomeMerchants from '../../ui/hooks/useHomeMerchants'
import ErrorView from '../../components/ErrorView/ErrorView'
import CurrentOrder from '../../components/Main/CurrentOrder/CurrentOrder'
import OrderAgain from '../../components/Main/OrderAgain/OrderAgain'
import MainLoadingUI from '../../components/Main/LoadingUI/MainLoadingUI'
import Banner from '../../components/Main/Banner/Banner'
import ErrandTiles from '../../components/Main/ErrandTiles/ErrandTiles'
import CustomApartmentIcon from '../../assets/SVG/imageComponents/CustomApartmentIcon'
import MainModalize from '../../components/Main/Modalize/MainModalize'
import { errorText } from '../../utils/errorText'
import useSetCurrentLocation from '../../ui/hooks/useSetCurrentLocation'
import ForceUpdate from '../../components/Update/ForceUpdate'
import useNetworkStatus from '../../utils/useNetworkStatus'
import DiscoveryCategoryRail from '../../components/Main/DiscoveryCategoryRail/DiscoveryCategoryRail'
import { logger } from '@dastras/core'

const SELECT_ADDRESS = gql`
  ${selectAddress}
`
const GET_BANNERS = gql`
  ${getBanners}
`
const GET_CUISINES = gql`
  ${RestaurantCuisines}
`

// Cards per home section; «Все» opens the rest.
const SECTION_LIMIT = 8
const MERCHANT_SECTIONS = ['errands', 'cafes', 'stores', 'orderAgain', 'cuisines', 'banner']
const sectionKeyExtractor = (item) => item
const menuParams = (type, menuTitle) => ({ selectedType: type, queryType: type, shopType: type, menuTitle })

function Main(props) {
  const Analytics = analytics()

  const { t, i18n } = useTranslation()
  const { isLoggedIn, profile } = useContext(UserContext)
  const { reFetchOrders } = useContext(OrdersContext)
  const { location, setLocation } = useContext(LocationContext)
  const configuration = useContext(ConfigurationContext)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const modalRef = useRef(null)
  const navigation = useNavigation()
  const themeContext = useContext(ThemeContext)
  const isRTL = i18n.dir() === 'rtl'
  // Stable per theme/direction: a fresh object every render re-ran the header
  // layout effect and the status-bar focus effect on every state change.
  const currentTheme = useMemo(() => ({
    isRTL,
    ...theme[themeContext.ThemeValue]
  }), [isRTL, themeContext.ThemeValue])
  const { c, scheme } = useDastras()
  const themedStyles = useMemo(() => styles(currentTheme), [currentTheme])
  const { isConnected: connect } = useNetworkStatus()

  const { merchants, error, failed, refetch: refetchMerchants } = useHomeMerchants(location)
  const { data: banners, refetch: refetchBanners } = useQuery(GET_BANNERS, {
    fetchPolicy: 'cache-and-network',
    nextFetchPolicy: 'cache-first'
  })
  // Only cuisines that a merchant nearby really has
  const { data: cuisinesData, refetch: refetchCuisines } = useQuery(GET_CUISINES, {
    variables: { latitude: location?.latitude, longitude: location?.longitude, shopType: 'restaurant' },
    skip: !location?.latitude || !location?.longitude,
    fetchPolicy: 'cache-and-network'
  })

  function onError(error) {
    logger.error('Main: request failed', error)
  }
  const [mutate] = useMutation(SELECT_ADDRESS, {
    onError
  })

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true)
    await Promise.allSettled([refetchMerchants(), refetchBanners(), refetchCuisines(), isLoggedIn ? reFetchOrders() : null])
    setIsRefreshing(false)
  }, [refetchMerchants, refetchBanners, refetchCuisines, reFetchOrders, isLoggedIn])
  useFocusEffect(
    useCallback(() => {
      if (Platform.OS === 'android') {
        StatusBar.setBackgroundColor(c.surface)
      }
      StatusBar.setBarStyle(scheme === 'dark' ? 'light-content' : 'dark-content')
    }, [c, scheme])
  )
  useEffect(() => {
    async function Track() {
      await Analytics.track(Analytics.events.NAVIGATE_TO_MAIN)
    }
    Track()
  }, [])
  const onOpen = () => {
    modalRef.current?.open()
  }

  const addressIcons = {
    House: CustomHomeIcon,
    Office: CustomWorkIcon,
    Apartment: CustomApartmentIcon,
    Other: CustomOtherIcon
  }

  const setAddressLocation = (address) => {
    // Close the sheet immediately so the tap feels instant. Switching the
    // location re-runs every restaurant query and re-renders the whole
    // Discovery screen; doing that synchronously here blocks the JS thread and
    // makes the close animation stutter / appear to "do nothing". Defer it
    // until after the close animation so the interaction stays smooth.
    modalRef.current?.close()
    InteractionManager.runAfterInteractions(() => {
      setLocation({
        _id: address._id,
        label: address.label,
        latitude: Number(address.location.coordinates[1]),
        longitude: Number(address.location.coordinates[0]),
        deliveryAddress: address.deliveryAddress,
        details: address.details
      })
      mutate({ variables: { id: address._id } })
    })
  }

  const { busy, setCurrentLocation } = useSetCurrentLocation(() => modalRef.current?.close())

  const modalHeader = () => (
    <View style={ds.modalAction}>
      <Button variant='quiet' icon='pin' label={t('currentLocation')} loading={busy} disabled={busy} block onPress={setCurrentLocation} />
    </View>
  )

  const modalFooter = () => (
    <View style={ds.modalAction}>
      <Button
        variant='quiet'
        icon='plus'
        label={t('addAddress')}
        block
        onPress={() => {
          modalRef.current?.close()
          navigation.navigate('AddNewAddress', {
            prevScreen: 'Main',
            ...location
          })
        }}
      />
    </View>
  )

  const stores = useMemo(() => (merchants || []).filter((r) => r.shopType === 'grocery').slice(0, SECTION_LIMIT), [merchants])
  const cafes = useMemo(() => (merchants || []).filter((r) => r.shopType !== 'grocery').slice(0, SECTION_LIMIT), [merchants])
  const shopTypes = useMemo(() => [...new Set((merchants || []).map((r) => r.shopType))], [merchants])
  const isEmpty = merchants?.length === 0
  const sections = useMemo(() => {
    if (isEmpty) return ['header', 'empty', 'errands', 'changeAddress']
    return merchants ? ['header', ...MERCHANT_SECTIONS] : ['header', 'loading', 'errands']
  }, [merchants, isEmpty])
  const isCustomerDemoMode = !!configuration?.enableCustomerDemoMode

  const openRestaurantCuisine = useCallback((item) => {
    navigation.navigate('Menu', { collection: item.name, ...menuParams('restaurant', 'dsCatFood') })
  }, [navigation])
  const seeAllRestaurants = useCallback(() => {
    navigation.navigate('Menu', menuParams('restaurant', 'dsCatFood'))
  }, [navigation])

  const renderSection = ({ item }) => {
    switch (item) {
      case 'header':
        return (
          <HomeHeader onOpenAddress={onOpen} shopTypes={shopTypes}>
            <CurrentOrder />
          </HomeHeader>
        )
      case 'loading':
        return location ? <MainLoadingUI /> : <Spinner />
      case 'empty':
        return (
          <View style={ds.message}>
            <DText variant='h3' align='center'>
              {isCustomerDemoMode
                ? t('No restaurants are available for the selected demo zone right now.')
                : t('We are currently not available in your location.')}
            </DText>
            <DText variant='body' color='inkMuted' align='center'>
              {isCustomerDemoMode
                ? t('Please verify the configured demo zone contains active restaurants.')
                : t('Please check back later or try a different location.')}
            </DText>
          </View>
        )
      case 'changeAddress':
        return (
          <View style={ds.message}>
            <Button variant='primary' label={t('Select different location')} onPress={onOpen} />
          </View>
        )
      case 'errands':
        return <ErrandTiles />
      case 'cafes':
        return <MainRestaurantCard title='dsCatFood' orders={cafes} menuParams={menuParams('restaurant', 'dsCatFood')} />
      case 'stores':
        return <MainRestaurantCard title='dsCatGrocery' orders={stores} menuParams={menuParams('grocery', 'dsCatGrocery')} />
      case 'orderAgain':
        return <OrderAgain />
      case 'cuisines':
        return <DiscoveryCategoryRail title={t('BrowseCuisines')} data={cuisinesData?.nearByRestaurantsCuisines} onItemPress={openRestaurantCuisine} onSeeAll={seeAllRestaurants} />
      case 'banner':
        return <Banner banners={banners?.banners} />
      default:
        return null
    }
  }

  if (failed || (!connect && !merchants)) {
    return <ErrorView refetchFunctions={[refetchMerchants, refetchBanners]} errorMessage={failed ? errorText(error, t) : undefined} />
  }
  return (
    <View style={[themedStyles.root, { backgroundColor: c.surface }]}>
      <View style={styles().mainContentContainer}>
        <FlatList
          data={sections}
          keyExtractor={sectionKeyExtractor}
          renderItem={renderSection}
          extraData={renderSection}
          contentContainerStyle={themedStyles.discoveryContent}
          showsVerticalScrollIndicator={false}
          initialNumToRender={4}
          maxToRenderPerBatch={2}
          windowSize={7}
          refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={handleRefresh} tintColor={c.saffron} colors={[c.saffron]} />}
        />
        <ForceUpdate />
      </View>
      <FloatingCartBar />
      <MainModalize modalRef={modalRef} isLoggedIn={isLoggedIn} addressIcons={addressIcons} modalHeader={modalHeader} modalFooter={modalFooter} setAddressLocation={setAddressLocation} profile={profile} location={location} />
    </View>
  )
}

const ds = StyleSheet.create({
  modalAction: { paddingHorizontal: space[4], paddingVertical: space[2] },
  message: { alignItems: 'center', gap: space[3], paddingHorizontal: space[5], paddingTop: space[6] }
})

export default Main
