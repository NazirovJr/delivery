/* eslint-disable indent */
import React, { useState, useEffect, useContext, useRef, useCallback, useMemo } from 'react'
import { View, ScrollView, StatusBar, Platform, Alert, TextInput, Dimensions, StyleSheet } from 'react-native'
import { useMutation, useQuery } from '@apollo/client'
import gql from 'graphql-tag'
import * as Crypto from 'expo-crypto'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Modalize } from 'react-native-modalize'
import { DELIVERY_QUOTE, getTipping } from '../../apollo/queries'
import { applyCoupon, placeOrder } from '../../apollo/mutations'
import { scale } from '../../utils/scaling'
import { theme } from '../../utils/themeColors'
import MapView, { Marker, PROVIDER_DEFAULT } from 'react-native-maps'
import ThemeContext from '../../ui/ThemeContext/ThemeContext'
import ConfigurationContext from '../../context/Configuration'
import UserContext from '../../context/User'
import OrdersContext from '../../context/Orders'

import { FlashMessage } from '../../ui/FlashMessage/FlashMessage'
import { useRestaurant } from '../../ui/hooks'
import { LocationContext } from '../../context/Location'
import { useFocusEffect, StackActions } from '@react-navigation/native'
import { calculateAmount, calculateDistance } from '../../utils/customFunctions'
import analytics from '../../utils/analytics'
import { useTranslation } from 'react-i18next'
import styles from './styles'
import { PUSH_MOMENT, usePushPermission } from '../../mode/usePushPermission'
import { customMapStyle } from '../../utils/customMapStyles'
import RestaurantMarker from '../../assets/SVG/restaurant-marker'
import CustomerMarker from '../../assets/SVG/customer-marker'
import { FulfillmentMode } from '../../components/Checkout/FulfillmentMode'
import { Instructions } from '../../components/Checkout/Instructions'
import PickUp from '../../components/Pickup'
import { RunSheet, ScheduleSheet } from '../../components/Checkout/ScheduleSheet'
import { isOpen } from '../../utils/customFunctions'
import { SCHEDULE_MIN_LEAD_MIN, formatRunAt, formatScheduledAt } from '../../utils/schedule'
import { WrongAddressModal } from '../../components/Checkout/WrongAddressModal'
import { calculateOrderPricing } from '../../utils/orderPricing'
import { populateCart } from '../../utils/populateCart'
import LiveActivityService from '../../utils/liveActivityService'
import { DEFAULT_RECIPIENT_PHONE, isValidRecipientPhone, loadLastRecipient, normalizeRecipientPhone, saveLastRecipient } from '../../utils/recipient'

import useNetworkStatus from '../../utils/useNetworkStatus'
import ErrorView from '../../components/ErrorView/ErrorView'
import useMultivendorTheme from '../../ui/designSystem/useMultivendorTheme'
import { SkeletonBlock } from '../../ui/designSystem'
import { AppBar, Button, Card, Chip, ChipRow, DText, Icon, IconButton, OptionRow, SheetRibbon, formatPrice, radius, space, useDastras } from '../../ui/dastras'
import { logger, mapsAvailable } from '@dastras/core'

// Constants
const PLACEORDER = gql`
  ${placeOrder}
`
const TIPPING = gql`
  ${getTipping}
`
const APPLY_COUPON = gql`
  ${applyCoupon}
`
const { height: HEIGHT } = Dimensions.get('window')

function Checkout(props) {
  const Analytics = analytics()

  const configuration = useContext(ConfigurationContext)
  const { reFetchOrders } = useContext(OrdersContext)
  const { isLoggedIn, profile, clearCart, restaurant: cartRestaurant, cart, cartCount, updateCart, isPickup, setIsPickup, instructions, coupon, setCoupon } = useContext(UserContext)

  const themeContext = useContext(ThemeContext)
  const { location } = useContext(LocationContext)
  const { t, i18n } = useTranslation()
  const { c, shadow } = useDastras()
  const { tokens } = useMultivendorTheme()
  const currentTheme = {
    isRTL: i18n.dir() === 'rtl',
    ...theme[themeContext.ThemeValue],
    ...tokens
  }
  const voucherModalRef = useRef(null)
  const tipModalRef = useRef(null)
  const checkoutMapRef = useRef(null)
  const [loadingData, setLoadingData] = useState(true)
  const [minimumOrder, setMinimumOrder] = useState('')
  const [orderDate, setOrderDate] = useState(new Date())
  const [scheduledFor, setScheduledFor] = useState(null)
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [localDelivery, setLocalDelivery] = useState(0)
  const [runAt, setRunAt] = useState(null)
  const [voucherCode, setVoucherCode] = useState('')
  const [tip, setTip] = useState(null)
  const [tipAmount, setTipAmount] = useState('')
  const calenderModalRef = useRef(null)
  const [paymentMode, setPaymentMode] = useState('COD')

  const { loading, data } = useRestaurant(cartRestaurant)
  const [loadingOrder, setLoadingOrder] = useState(false)
  const [forOther, setForOther] = useState(false)
  const [recipientName, setRecipientName] = useState('')
  const [recipientPhone, setRecipientPhone] = useState(DEFAULT_RECIPIENT_PHONE)
  const [recipientErrors, setRecipientErrors] = useState({})
  const [lastRecipient, setLastRecipient] = useState(null)
  const restaurantCoordinates = data?.restaurant?.location?.coordinates
  const latOrigin = Number(restaurantCoordinates?.[1])
  const lonOrigin = Number(restaurantCoordinates?.[0])
  const hasRestaurantCoordinates =
    restaurantCoordinates?.[0] != null &&
    restaurantCoordinates?.[1] != null &&
    restaurantCoordinates[0] !== '' &&
    restaurantCoordinates[1] !== '' &&
    Number.isFinite(latOrigin) &&
    Number.isFinite(lonOrigin) &&
    Math.abs(latOrigin) <= 90 &&
    Math.abs(lonOrigin) <= 180
  const initialRegion = hasRestaurantCoordinates
    ? {
        latitude: latOrigin,
        longitude: lonOrigin,
        latitudeDelta: 0.4,
        longitudeDelta: 0.5
      }
    : null
  const customerLatitude = Number(location?.latitude)
  const customerLongitude = Number(location?.longitude)
  const hasCustomerCoordinates =
    !isPickup &&
    location?.latitude != null &&
    location?.longitude != null &&
    Number.isFinite(customerLatitude) &&
    Number.isFinite(customerLongitude) &&
    Math.abs(customerLatitude) <= 90 &&
    Math.abs(customerLongitude) <= 180

  const fitCheckoutMap = useCallback(() => {
    if (!hasRestaurantCoordinates) return

    const coordinates = [{ latitude: latOrigin, longitude: lonOrigin }]
    if (hasCustomerCoordinates) {
      coordinates.push({
        latitude: customerLatitude,
        longitude: customerLongitude
      })
    }

    checkoutMapRef.current?.fitToCoordinates(coordinates, {
      animated: false,
      edgePadding: { top: 36, right: 36, bottom: 56, left: 36 }
    })
  }, [customerLatitude, customerLongitude, hasCustomerCoordinates, hasRestaurantCoordinates, latOrigin, lonOrigin])

  useEffect(() => {
    fitCheckoutMap()
  }, [fitCheckoutMap])
  const [isModalVisible, setisModalVisible] = useState(false)
  const [orderConfirmedTime, setOrderConfirmedTime] = useState(null)
  // When demo mode is enabled the order should go through with whatever
  // location is active, without forcing the user into the address flow.
  // The `isDemoDefaultLocation` flag only lives on the location built by
  // LocationProvider, so it is lost the moment the user picks any other
  // location (current location, map tap, etc.). Gate on demo mode + valid
  // coordinates instead so place order works in all demo-mode cases.
  const isDemoDeliveryLocation = !!(
    configuration?.enableCustomerDemoMode &&
    location?.latitude &&
    location?.longitude
  )

  const restaurant = data?.restaurant

  const onModalOpen = (modalRef) => {
    const modal = modalRef.current
    if (modal) {
      modal.open()
    }
  }

  const onModalClose = (modalRef) => {
    const modal = modalRef.current
    if (modal) {
      modal.close()
    }
  }

  const handleCartNavigation = async () => {
    setisModalVisible(false)
    props?.navigation.navigate('CartAddress')
  }

  function onCouponCompleted(data) {
    const couponData = data?.coupon?.coupon
    if (couponData) {
      if (couponData.enabled) {
        setCoupon(couponData)
        FlashMessage({
          message: t('coupanApply')
        })
        setVoucherCode('')
        onModalClose(voucherModalRef)
        setLoadingOrder(false)
      } else {
        FlashMessage({
          message: t('coupanFailed')
        })
        setLoadingOrder(false)
      }
    } else {
      // If no coupon data, show the message from the response
      FlashMessage({
        message: data?.coupon?.message || t('invalidCoupan')
      })
      setLoadingOrder(false)
    }
  }

  function onCouponError() {
    FlashMessage({
      message: t('invalidCoupan')
    })
    setLoadingOrder(false)
  }

  const [mutateCoupon, { loading: couponLoading }] = useMutation(APPLY_COUPON, {
    onCompleted: onCouponCompleted,
    onError: onCouponError
  })

  const { data: dataTip } = useQuery(TIPPING, {
    fetchPolicy: 'cache-and-network',
    nextFetchPolicy: 'cache-first',
    notifyOnNetworkStatusChange: true
  })

  // One key per distinct checkout: a double tap or retry resends it, a changed cart/address/payment gets a new one
  const idempotencyRef = useRef(null)
  const askPushPermission = usePushPermission()
  const [mutateOrder, { loading: mutateOrderLoading }] = useMutation(PLACEORDER, {
    onCompleted,
    onError
  })

  const [selectedTip, setSelectedTip] = useState()
  const itemsTotal = useMemo(
    () => Number(calculateOrderPricing({ cart, discountPercent: coupon?.discount }).discountedSubtotal.toFixed(2)),
    [cart, coupon?.discount]
  )
  const quoteLat = Number(location?.latitude)
  const quoteLon = Number(location?.longitude)
  const { data: quoteData } = useQuery(DELIVERY_QUOTE, {
    variables: { restaurant: cartRestaurant, latitude: quoteLat, longitude: quoteLon, itemsTotal },
    skip: isPickup || !cartRestaurant || !Number.isFinite(quoteLat) || !Number.isFinite(quoteLon) || (!quoteLat && !quoteLon),
    fetchPolicy: 'network-only'
  })
  // No answer yet (or no network): keep the local estimate so ordering is never blocked
  const quote = isPickup ? null : quoteData?.deliveryQuote
  const deliveryCharges = quote?.available ? Number(quote.fee) : localDelivery
  const zoneBlocked = !!quote && !quote.available
  const nextRuns = quote?.available ? quote.nextRuns || [] : []
  const isRun = !!quote?.available && !!quote.runTimes?.length
  const freeFrom = quote?.available ? Number(quote.freeFrom) || 0 : 0
  const pricing = useMemo(() => calculateOrderPricing({
    cart,
    discountPercent: coupon?.discount,
    taxPercent: restaurant?.tax,
    delivery: isPickup ? 0 : deliveryCharges,
    tip: isPickup ? 0 : tip || selectedTip
  }), [cart, coupon?.discount, deliveryCharges, isPickup, restaurant?.tax, selectedTip, tip])
  const inset = useSafeAreaInsets()

  function onTipping() {
    if (isNaN(tipAmount)) FlashMessage({ message: t('invalidAmount') })
    else if (Number(tipAmount) <= 0) {
      FlashMessage({ message: t('amountMustBe') })
    } else {
      setTip(tipAmount)
      setTipAmount(null)
      onModalClose(tipModalRef)
    }
  }

  useEffect(() => {
    if (tip) {
      setSelectedTip(null)
    }
    // uncomment it if you want to select the tip by default
    // else if (dataTip && !selectedTip) {
    //   setSelectedTip(dataTip.tips.tipVariations[1])
    // }
  }, [tip, data])

  useEffect(() => {
    let isSubscribed = true
    ;(async () => {
      if (data && !!data?.restaurant) {
        const latOrigin = Number(data?.restaurant.location.coordinates[1])
        const lonOrigin = Number(data?.restaurant.location.coordinates[0])
        const latDest = Number(location.latitude)
        const longDest = Number(location.longitude)
        const distance = calculateDistance(latOrigin, lonOrigin, latDest, longDest)

        let costType = configuration.costType
        let amount = calculateAmount(costType, configuration.deliveryRate, distance)

        if (isSubscribed) {
          setLocalDelivery(amount > 0 ? amount : configuration.deliveryRate)
        }
      }
    })()
    return () => {
      isSubscribed = false
    }
  }, [data, location])

  useFocusEffect(
    useCallback(() => {
      if (Platform.OS === 'android') {
        StatusBar.setBackgroundColor(currentTheme.menuBar)
      }
      StatusBar.setBarStyle(themeContext.ThemeValue === 'Dark' ? 'light-content' : 'dark-content')
    }, [currentTheme.menuBar, themeContext.ThemeValue])
  )

  useEffect(() => {
    props?.navigation.setOptions({ headerShown: false })
  }, [props?.navigation])

  useEffect(() => {
    if (!data) return
    didFocus()
  }, [data])
  useEffect(() => {
    async function Track() {
      await Analytics.track(Analytics.events.NAVIGATE_TO_CART)
    }
    Track()
  }, [])
  useEffect(() => {
    if (cart && cartCount > 0) {
      if (data && data?.restaurant && (!data?.restaurant?.isAvailable || !isOpen(data?.restaurant))) {
        showAvailablityMessage()
      }
    }
  }, [data])

  const { isConnected: connect, setIsConnected: setConnect } = useNetworkStatus()
  if (!connect) return <ErrorView refetchFunctions={[]} />
  const showAvailablityMessage = () => {
    Alert.alert(
      data?.restaurant?.name || '',
      t('restaurantClosed'),
      [
        {
          text: t('backToRestaurants'),
          onPress: () => {
            props?.navigation.navigate({
              name: 'Main',
              merge: true, pop: true
            })
          },
          style: 'cancel'
        },
        {
          text: t('close'),
          onPress: () => {},
          style: 'cancel'
        }
      ],
      { cancelable: true }
    )
  }

  function onCompleted(data) {
    idempotencyRef.current = null
    const placedOrder = data?.placeOrder
    askPushPermission(PUSH_MOMENT.FIRST_ORDER)
    setOrderConfirmedTime(new Date())
    reFetchOrders()
    Analytics.track(Analytics.events.ORDER_PLACED, {
      userId: data?.placeOrder.user._id,
      orderId: data?.placeOrder.orderId,
      name: data?.placeOrder.user.name,
      email: data?.placeOrder.user.email,
      restaurantName: data?.placeOrder.restaurant.name,
      restaurantAddress: data?.placeOrder.restaurant.address,
      orderPaymentMethod: data?.placeOrder.paymentMethod,
      orderItems: data?.placeOrder.items,
      orderAmount: data?.placeOrder.orderAmount,
      orderPaidAmount: data?.placeOrder.paidAmount,
      tipping: data?.placeOrder.tipping,
      orderStatus: data?.placeOrder.orderStatus,
      orderDate: data?.placeOrder.orderDate
    })
    if (paymentMode === 'COD') {
      if (placedOrder?._id && !placedOrder?.isPickedUp) {
        LiveActivityService.initiateForOrder({
          orderId: placedOrder._id.toString(),
          displayOrderId: placedOrder.orderId.toString()
        }).catch((error) => {
          logger.warn('Live Activity could not be started', error)
        })
      }
      // Pop the Cart/CartAddress/Checkout screens off the stack (Main is
      // already mounted underneath, so this doesn't remount it) and push
      // OrderDetail with its normal animated transition instead of using
      // navigation.reset, which swaps the whole stack instantly with no
      // animation and produced a blank/black flash before this screen painted.
      props.navigation.dispatch(StackActions.popToTop())
      props.navigation.navigate('OrderDetail', {
        _id: data?.placeOrder?._id,
        order: data?.placeOrder
      })
      clearCart()
    }
  }
  function onError(error) {
    setLoadingOrder(false)
    const message = error?.graphQLErrors?.[0]?.message
    if (message === "Sorry! we can't deliver to your address." || message === 'Delivery zone not found') {
      setisModalVisible(true)
      return
    }
    // Order errors (closed, out of stock, minimum order, zone) come from the server already translated
    FlashMessage({ message: message || t('networkError'), duration: 4000 })
  }

  function calculateTip() {
    return pricing.tipAmount
  }

  function taxCalculation() {
    return pricing.taxationAmount.toFixed(2)
  }

  function calculatePrice(delivery = 0, withDiscount) {
    const itemTotal = withDiscount ? pricing.discountedSubtotal : pricing.subtotal
    return (itemTotal + (delivery > 0 ? deliveryCharges : 0)).toFixed(2)
  }

  useEffect(() => {
    loadLastRecipient().then(setLastRecipient)
  }, [])

  function toggleForOther() {
    setForOther((on) => !on)
    setRecipientErrors({})
  }

  function applyLastRecipient() {
    setRecipientName(lastRecipient.name)
    setRecipientPhone(lastRecipient.phone)
    setRecipientErrors({})
  }

  function validateRecipient() {
    const errors = {}
    if (!recipientName.trim()) errors.name = t('dsRecipientNameRequired')
    if (!isValidRecipientPhone(recipientPhone)) errors.phone = t('dsRecipientPhoneInvalid')
    setRecipientErrors(errors)
    return !errors.name && !errors.phone
  }

  useEffect(() => {
    setRunAt((prev) => (prev && nextRuns.includes(prev) ? prev : nextRuns[0] || null))
  }, [quote])

  const isScheduled = !isPickup && (isRun ? !!runAt : !!scheduledFor)

  function validateOrder() {
    if (forOther && !validateRecipient()) return false
    if (!data?.restaurant?.isAvailable || (!isScheduled && !isOpen(data?.restaurant))) {
      showAvailablityMessage()
      return
    }
    if (zoneBlocked) {
      FlashMessage({ message: quote.message || t('dsNoDelivery') })
      return false
    }
    if (isRun && !runAt) {
      FlashMessage({ message: t('dsRunNone') })
      return false
    }
    if (isScheduled && !isRun && scheduledFor < Date.now() + SCHEDULE_MIN_LEAD_MIN * 60000) {
      setScheduledFor(null)
      FlashMessage({ message: t('dsScheduleHint') })
      return false
    }
    if (!cart.length) {
      FlashMessage({
        message: t('validateItems')
      })
      return false
    }
    if (calculatePrice(deliveryCharges, true) < minimumOrder) {
      FlashMessage({
        message: `The minimum amount of (${configuration.currencySymbol} ${minimumOrder}) for your order has not been reached.`
        // message: `(${t(minAmount)}) (${configuration.currencySymbol
        //   } ${minimumOrder}) (${t(forYourOrder)})`
      })
      return false
    }
    if (!isPickup && !location?._id && !isDemoDeliveryLocation) {
      props?.navigation.navigate('CartAddress')
      return false
    }
    if (!paymentMode) {
      FlashMessage({
        message: t('setPaymentMethod')
      })
      return false
    }
    if (!profile?.phone?.length) {
      props?.navigation.navigate('PhoneNumber', { name: profile?.name, screen: 'Checkout' })
      return false
    }
    if (profile?.phone?.length > 0 && !profile?.phoneIsVerified) {
      FlashMessage({
        message: t('numberVerificationAlert')
      })
      props?.navigation.navigate('PhoneNumber', { name: profile?.name, screen: 'Checkout' })
      return false
    }
    return true
  }

  function transformOrder(cartData) {
    return cartData?.map((food) => {
      return {
        food: food?._id,
        quantity: food?.quantity,
        variation: food?.variation._id,
        addons: food?.addons
          ? food?.addons.map(({ _id, options }) => ({
              _id,
              options: options.map(({ _id }) => _id)
            }))
          : [],
        specialInstructions: food?.specialInstructions
      }
    })
  }
  async function onPayment() {
    try {
      const items = transformOrder(cart)
      const orderVariables = {
        restaurant: cartRestaurant,
        orderInput: items,
        paymentMethod: paymentMode,
        couponCode: coupon ? coupon.title : null,
        tipping: +calculateTip(),
        taxationAmount: +taxCalculation(),
        orderDate: orderDate,
        isPickedUp: isPickup,
        deliveryCharges: isPickup ? 0 : deliveryCharges,
        instructions
      }
      if (isScheduled) orderVariables.scheduledFor = isRun ? runAt : new Date(scheduledFor).toISOString()

      if (forOther) {
        orderVariables.recipient = { name: recipientName.trim(), phone: normalizeRecipientPhone(recipientPhone) }
        saveLastRecipient(orderVariables.recipient)
      }

      if (isPickup) {
        // For pickup, use the location from context
        orderVariables.address = {
          label: 'Current Location',
          deliveryAddress: 'Pickup',
          details: 'User will pick up the order',
          longitude: '' + location.longitude,
          latitude: '' + location.latitude
        }
      } else {
        // For delivery, use the selected address.
        // Re-derive the demo flag from `isDemoDeliveryLocation` (demo mode +
        // valid coords) instead of reading it off the location object. The
        // `isDemoDefaultLocation`/`demoZoneId` fields only exist on the
        // location built by LocationProvider and are lost the moment the user
        // re-selects an address from the header sheet — which made a second
        // order fail with "can't deliver to your address" until the app was
        // killed. Falling back to the configured demo zone keeps the bypass
        // consistent in real time.
        orderVariables.address = {
          label: location.label,
          deliveryAddress: location.deliveryAddress,
          details: location.details,
          longitude: '' + location.longitude,
          latitude: '' + location.latitude,
          isDemoDefaultLocation:
            isDemoDeliveryLocation || !!location.isDemoDefaultLocation,
          demoZoneId:
            location.demoZoneId || configuration?.customerDemoZoneId || null
        }
      }

      const fingerprint = JSON.stringify({ ...orderVariables, orderDate: null })
      if (idempotencyRef.current?.fingerprint !== fingerprint) {
        idempotencyRef.current = { fingerprint, key: Crypto.randomUUID() }
      }
      orderVariables.idempotencyKey = idempotencyRef.current.key

      await mutateOrder({ variables: orderVariables })
      setLoadingOrder(false)
      setIsPickup(false)
    } catch (error) {
      logger.error('Error placing order', error)
    }
  }

  async function didFocus() {
    const { restaurant } = data
    setMinimumOrder(restaurant.minimumOrder)
    if (props?.navigation.isFocused()) {
      setLoadingData(false)
    }
    try {
      if (cartCount && cart) {
        const transformCart = populateCart(restaurant, cart)

        if (props?.navigation.isFocused()) {
          const updatedItems = transformCart.map((item) => item.cartItem)
          if (updatedItems.length === 0) await clearCart()
          await updateCart(updatedItems)
          if (cart.length !== updatedItems.length) {
            FlashMessage({
              message: t('itemNotAvailable')
            })
          }
        }
      } else {
        return
      }
    } catch (e) {
      FlashMessage({
        message: e.message
      })
    }
  }

  function loadginScreen() {
    return (
      <View style={[styles(currentTheme).screenBackground, styles(currentTheme).checkoutSkeleton]}>
        <SkeletonBlock height={scale(132)} borderRadius={scale(16)} />
        <SkeletonBlock height={scale(48)} borderRadius={scale(24)} />
        <View style={styles(currentTheme).skeletonSection}>
          <SkeletonBlock width='58%' height={scale(17)} borderRadius={scale(7)} />
          <SkeletonBlock width='82%' height={scale(12)} borderRadius={scale(6)} />
        </View>
        <View style={styles(currentTheme).skeletonSection}>
          <SkeletonBlock width='32%' height={scale(20)} borderRadius={scale(7)} />
          <SkeletonBlock height={scale(44)} borderRadius={scale(10)} />
        </View>
        <View style={styles(currentTheme).skeletonPills}>
          {[0, 1, 2, 3].map((item) => (
            <SkeletonBlock key={item} width='23%' height={scale(38)} borderRadius={scale(19)} />
          ))}
        </View>
        <View style={styles(currentTheme).skeletonSection}>
          <SkeletonBlock width='44%' height={scale(20)} borderRadius={scale(7)} />
          {[0, 1, 2, 3].map((item) => (
            <View key={item} style={styles(currentTheme).skeletonBillRow}>
              <SkeletonBlock width='35%' height={scale(12)} borderRadius={scale(6)} />
              <SkeletonBlock width='18%' height={scale(12)} borderRadius={scale(6)} />
            </View>
          ))}
        </View>
      </View>
    )
  }
  let deliveryTime = Math.floor((orderDate - Date.now()) / 1000 / 60)
  if (deliveryTime < 1) deliveryTime += restaurant?.deliveryTime
  const shouldShowInitialLoader = !restaurant && (loading || loadingData)
  if (shouldShowInitialLoader) {
    return (
      <View style={{ flex: 1, backgroundColor: c.surface }}>
        <View style={{ paddingTop: inset.top }}>
          <AppBar title={t('titleCheckout')} onBack={() => props?.navigation.goBack()} backLabel={t('dsBack')} />
        </View>
        {loadginScreen()}
      </View>
    )
  }

  const couponDiscount = coupon ? Number(calculatePrice(0, false)) - Number(calculatePrice(0, true)) : 0
  const addressLabel = location?.deliveryAddress === 'Current Location' ? t('currentLocation') : location?.deliveryAddress
  const openAddressPicker = () => {
    if (profile?.addresses && !profile.addresses.length) {
      props?.navigation.navigate('AddNewAddress', { prevScreen: 'Checkout', latitude: location?.latitude, longitude: location?.longitude })
    } else {
      props?.navigation.navigate('CartAddress', { address: location })
    }
  }

  return (
    <>
      <View style={[styles(currentTheme).mainContainer, { backgroundColor: c.surface }]}>
        <View style={{ paddingTop: inset.top, backgroundColor: c.surface }}>
          <AppBar
            title={t('titleCheckout')}
            subtitle={restaurant?.name}
            onBack={() => props?.navigation.goBack()}
            backLabel={t('dsBack')}
          />
        </View>
        {!!cart.length && (
          <>
            <ScrollView
              showsVerticalScrollIndicator={false}
              style={styles().flex}
              contentContainerStyle={styles(currentTheme).checkoutContent}
            >
              <View>
                <View style={styles(currentTheme).mapCard}>
                  {initialRegion && mapsAvailable() ? (
                    <View style={styles(currentTheme).mapView}>
                      <MapView
                        ref={checkoutMapRef}
                        style={styles().flex}
                        scrollEnabled
                        zoomEnabled
                        zoomControlEnabled={Platform.OS === 'android'}
                        rotateEnabled={false}
                        loadingEnabled
                        loadingBackgroundColor={currentTheme.themeBackground}
                        loadingIndicatorColor={c.blue}
                        initialRegion={initialRegion}
                        customMapStyle={customMapStyle}
                        provider={PROVIDER_DEFAULT}
                        onMapReady={fitCheckoutMap}
                      >
                        <Marker
                          coordinate={{ latitude: latOrigin, longitude: lonOrigin }}
                          tracksViewChanges={false}
                        >
                          <RestaurantMarker />
                        </Marker>
                        {hasCustomerCoordinates && (
                          <Marker
                            coordinate={{
                              latitude: customerLatitude,
                              longitude: customerLongitude
                            }}
                            tracksViewChanges={false}
                          >
                            <CustomerMarker />
                          </Marker>
                        )}
                      </MapView>
                      {!!restaurant?.name && (
                        <View style={[styles(currentTheme).mapLabel, { backgroundColor: c.surfaceRaised, borderColor: c.line }]}>
                          <Icon name='basket' size={16} color={c.ink} />
                          <DText variant='caption' numberOfLines={1}>{restaurant.name}</DText>
                        </View>
                      )}
                    </View>
                  ) : (
                    <View style={[styles(currentTheme).mapView, styles(currentTheme).mapUnavailable, { backgroundColor: c.surfaceSunken }]}>
                      <Icon name='pin' size={28} color={c.inkMuted} />
                      <DText variant='bodyStrong' color='inkMuted' align='center'>{t('mapPreviewUnavailable')}</DText>
                    </View>
                  )}
                </View>
                <FulfillmentMode theme={currentTheme} setIsPickup={setIsPickup} isPickup={isPickup} t={t} />
                <View style={ds.sections}>
                  {!isPickup && (
                    <View style={ds.block}>
                      <DText variant='h3'>{t('dsWhere')}</DText>
                      <OptionRow
                        icon='pin'
                        title={addressLabel || t('dsChooseAddress')}
                        sub={t('dsChange')}
                        hideControl
                        onPress={openAddressPicker}
                      />
                    </View>
                  )}

                  <OptionRow
                    icon='clock'
                    title={isRun
                      ? (runAt ? t('dsDeliverWhen', { when: formatRunAt(runAt, t) }) : t('dsRunNone'))
                      : isScheduled ? t('dsDeliverWhen', { when: formatScheduledAt(scheduledFor, t) }) : `${t(isPickup ? 'pickUp' : 'delivery')} ${deliveryTime} ${t('mins')}`}
                    sub={isRun ? t('dsRunDelivery', { area: quote.areaTitle }) : t('dsChange')}
                    hideControl
                    onPress={() => onModalOpen(calenderModalRef)}
                  />

                  {zoneBlocked && <DText variant='caption' style={{ color: c.danger }}>{quote.message || t('dsNoDelivery')}</DText>}

                  <Instructions theme={currentTheme} title={t('orderComment')} message={instructions} />

                  <View style={ds.block}>
                    <OptionRow icon='user' title={t('dsOrderForOther')} multiple checked={forOther} hideControl={false} onPress={toggleForOther} />
                    {forOther && (
                      <>
                        {!!lastRecipient && !recipientName && (
                          <Button variant='ghost' size='sm' label={`${t('dsUseLastRecipient')}: ${lastRecipient.name}`} onPress={applyLastRecipient} />
                        )}
                        <DText variant='label' color='inkMuted'>{t('dsRecipientName')}</DText>
                        <TextInput
                          value={recipientName}
                          onChangeText={setRecipientName}
                          placeholder={t('dsRecipientName')}
                          placeholderTextColor={c.inkMuted}
                          autoComplete='name'
                          style={[ds.input, { color: c.ink, borderColor: recipientErrors.name ? c.danger : c.line, backgroundColor: c.surface }]}
                        />
                        {!!recipientErrors.name && <DText variant='caption' style={{ color: c.danger }}>{recipientErrors.name}</DText>}
                        <DText variant='label' color='inkMuted'>{t('dsRecipientPhone')}</DText>
                        <TextInput
                          value={recipientPhone}
                          onChangeText={setRecipientPhone}
                          keyboardType='phone-pad'
                          placeholder='+992 ...'
                          placeholderTextColor={c.inkMuted}
                          style={[ds.input, { color: c.ink, borderColor: recipientErrors.phone ? c.danger : c.line, backgroundColor: c.surface }]}
                        />
                        {!!recipientErrors.phone && <DText variant='caption' style={{ color: c.danger }}>{recipientErrors.phone}</DText>}
                        <DText variant='caption' color='inkMuted'>{t('dsRecipientHint')}</DText>
                      </>
                    )}
                  </View>

                  {isLoggedIn && profile && (
                    <View style={ds.block}>
                      <DText variant='h3'>{t('titlePayment')}</DText>
                      <OptionRow icon='cash' title={t('dsCashCourier')} checked onPress={() => setPaymentMode('COD')} />
                      {configuration?.transferEnabled && !restaurant?.ownDelivery && <DText variant='caption' color='inkMuted'>{t('dsTransferHint')}</DText>}
                    </View>
                  )}

                  {!coupon && (
                    <OptionRow icon='tag' title={t('applyVoucher')} hideControl onPress={() => onModalOpen(voucherModalRef)} />
                  )}
                  {!!coupon && (
                    <View style={ds.block}>
                      <DText variant='h3'>{t('dsVoucher')}</DText>
                      <OptionRow
                        icon='tag'
                        title={`${coupon.title} · ${t('dsApplied')}`}
                        sub={`-${formatPrice(couponDiscount)}`}
                        checked
                        hideControl
                      />
                      <Button variant='ghost' size='sm' label={t('remove')} onPress={() => setCoupon(null)} />
                    </View>
                  )}

                  {!isPickup && !!dataTip && (
                    <View style={ds.block}>
                      <View style={ds.tipHead}>
                        <DText variant='h3'>{t('AddTip')}</DText>
                        <DText variant='caption' color='inkMuted'>{t('optional')}</DText>
                      </View>
                      <ChipRow style={{ paddingHorizontal: 0 }}>
                        {dataTip.tips.tipVariations.map((label) => (
                          <Chip
                            key={label}
                            label={formatPrice(Number(label))}
                            selected={selectedTip === label}
                            onPress={() => {
                              props?.navigation.setParams({ tipAmount: null })
                              setTip(null)
                              setSelectedTip((prevState) => (prevState === label ? null : label))
                            }}
                          />
                        ))}
                        <Chip label={tip ? formatPrice(Number(tip)) : t('Other')} selected={!!tip} onPress={() => onModalOpen(tipModalRef)} />
                      </ChipRow>
                    </View>
                  )}

                  <Card style={[ds.totals, { borderColor: c.line }]}>
                    <DText variant='h3'>{t('paymentSummary')}</DText>
                    <SummaryRow label={t('dsDishes')} value={formatPrice(pricing.subtotal)} />
                    {!isPickup && (
                      <SummaryRow
                        label={t('dsDelivery')}
                        value={quote?.available && deliveryCharges === 0 && Number(quote.baseFee) > 0 ? t('dsFree') : formatPrice(deliveryCharges)}
                        was={quote?.available && deliveryCharges === 0 && Number(quote.baseFee) > 0 ? formatPrice(Number(quote.baseFee)) : null}
                      />
                    )}
                    {!isPickup && !!restaurant?.ownDelivery && <DText variant='caption' color='inkMuted'>{t('dsOwnDelivery')}</DText>}
                    {!isPickup && freeFrom > 0 && (
                      <DText variant='caption' color='inkMuted'>
                        {deliveryCharges > 0 && itemsTotal < freeFrom
                          ? t('dsFreeDeliveryAdd', { amount: formatPrice(freeFrom - itemsTotal) })
                          : t('dsFreeDeliveryFrom', { amount: formatPrice(freeFrom) })}
                      </DText>
                    )}
                    {pricing.taxationAmount > 0 && <SummaryRow label={t('taxFee')} value={formatPrice(pricing.taxationAmount)} />}
                    {!isPickup && <SummaryRow label={t('tip')} value={formatPrice(pricing.tipAmount)} />}
                    {!!coupon && <SummaryRow label={t('voucherDiscount')} value={`-${formatPrice(couponDiscount)}`} />}
                    <View style={[ds.divider, { backgroundColor: c.line }]} />
                    <View style={ds.row}>
                      <DText variant='h3'>{t('dsTotal')}</DText>
                      <DText variant='price'>{formatPrice(pricing.total)}</DText>
                    </View>
                  </Card>

                  <View style={{ gap: space[1] }}>
                    <DText variant='caption' color='inkMuted'>{t('condition1')}</DText>
                    <DText variant='caption' color='inkMuted'>{t('condition2')}</DText>
                  </View>
                </View>
              </View>
            </ScrollView>
            {!isModalOpen && (
              <View style={[ds.bottom, { backgroundColor: c.surfaceRaised, paddingBottom: Math.max(inset.bottom, space[3]) }, shadow.float]}>
                <Button
                  variant='primary'
                  size='lg'
                  block
                  loading={loadingOrder}
                  label={t('dsPlaceOrder')}
                  trailing={formatPrice(pricing.total)}
                  onPress={() => {
                    if (validateOrder()) {
                      setLoadingOrder(true)
                      onPayment()
                    }
                  }}
                />
              </View>
            )}
          </>
        )}

        {/* Tip Modal */}
        <Modalize ref={tipModalRef} {...sheetProps(c)} modalHeight={360}>
          <View style={ds.sheet}>
            <SheetRibbon />
            <View style={ds.sheetHead}>
              <Icon name='cash' size={22} color={c.ink} />
              <DText variant='h2' style={{ flex: 1 }}>{t('AddTip')}</DText>
              <IconButton icon='close' variant='ghost' label={t('dsBack')} onPress={() => onModalClose(tipModalRef)} />
            </View>
            <View style={ds.block}>
              <DText variant='label' color='inkMuted'>{t('enterAmount')}</DText>
              <TextInput
                keyboardType='numeric'
                placeholder='25'
                placeholderTextColor={c.inkMuted}
                value={tipAmount}
                onChangeText={(text) => setTipAmount(text)}
                style={[ds.input, { color: c.ink, borderColor: c.line, backgroundColor: c.surface }]}
              />
            </View>
            <Button variant='primary' size='lg' block disabled={!tipAmount} label={t('apply')} onPress={onTipping} />
          </View>
        </Modalize>
        {/* Voucher Modal */}
        <Modalize ref={voucherModalRef} {...sheetProps(c)} modalHeight={360}>
          <View style={ds.sheet}>
            <SheetRibbon />
            <View style={ds.sheetHead}>
              <Icon name='tag' size={22} color={c.ink} />
              <DText variant='h2' style={{ flex: 1 }}>{t('applyVoucher')}</DText>
              <IconButton icon='close' variant='ghost' label={t('dsBack')} onPress={() => onModalClose(voucherModalRef)} />
            </View>
            <View style={ds.block}>
              <DText variant='label' color='inkMuted'>{t('enterCode')}</DText>
              <TextInput
                placeholder={t('inputCode')}
                placeholderTextColor={c.inkMuted}
                value={voucherCode}
                onChangeText={(text) => setVoucherCode(text)}
                style={[ds.input, { color: c.ink, borderColor: c.line, backgroundColor: c.surface }]}
              />
            </View>
            <Button
              variant='primary'
              size='lg'
              block
              disabled={!voucherCode}
              loading={couponLoading}
              label={t('apply')}
              onPress={() => {
                mutateCoupon({ variables: { coupon: voucherCode, restaurantId: data?.restaurant?._id } })
              }}
            />
          </View>
        </Modalize>
      </View>
      <View
        style={{
          paddingBottom: inset.bottom,
          backgroundColor: currentTheme.themeBackground
        }}
      />
      <Modalize ref={calenderModalRef} {...sheetProps(c)} modalHeight={HEIGHT * 0.7}>
        <View style={ds.sheet}>
          <SheetRibbon />
          {isRun
            ? <RunSheet areaTitle={quote.areaTitle} runs={nextRuns} value={runAt} t={t} onApply={(value) => { setRunAt(value); calenderModalRef.current.close() }} />
            : isPickup
            ? (
              <>
                <PickUp minimumTime={restaurant?.deliveryTime} setOrderDate={setOrderDate} isPickedUp={isPickup} setIsPickedUp={setIsPickup} orderDate={orderDate} pickupTextColor={c.ink} />
                <Button variant='primary' size='lg' block label={t('apply')} onPress={() => calenderModalRef.current.close()} />
              </>
              )
            : <ScheduleSheet openingTimes={restaurant?.openingTimes} value={scheduledFor} t={t} onApply={(value) => { setScheduledFor(value); calenderModalRef.current.close() }} />}
        </View>
      </Modalize>
      <WrongAddressModal theme={currentTheme} modalVisible={isModalVisible} setModalVisible={() => setisModalVisible(!isModalVisible)} handleNavigation={handleCartNavigation} />
    </>
  )
}

function SummaryRow({ label, value, was }) {
  return (
    <View style={ds.row}>
      <DText color='inkMuted'>{label}</DText>
      <View style={ds.was}>
        {!!was && <DText color='inkMuted' style={{ textDecorationLine: 'line-through' }}>{was}</DText>}
        <DText variant='bodyStrong'>{value}</DText>
      </View>
    </View>
  )
}

const sheetProps = (c) => ({
  withHandle: false,
  modalStyle: { backgroundColor: c.surfaceRaised, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl },
  overlayStyle: { backgroundColor: 'rgba(12, 26, 79, 0.55)' }
})

const ds = StyleSheet.create({
  sections: { paddingTop: space[3], gap: space[5] },
  block: { gap: space[2] },
  tipHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  totals: { borderWidth: 1, borderRadius: radius.md, gap: space[2] },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[3] },
  was: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  divider: { height: 1, marginVertical: space[1] },
  bottom: { paddingHorizontal: space[4], paddingTop: space[3] },
  sheet: { padding: space[4], paddingTop: space[6], gap: space[3] },
  sheetHead: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  input: { height: 48, borderWidth: 1, borderRadius: radius.sm, paddingHorizontal: space[3], fontFamily: 'Onest-Regular', fontSize: 15 }
})

export default Checkout
