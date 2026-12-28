import React, { useState, useEffect, useContext, useRef, useCallback } from 'react'
import { View, ScrollView, StatusBar, Platform, Alert, Dimensions, StyleSheet } from 'react-native'
import useScrollToError from '../../ui/hooks/useScrollToError'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Modalize } from 'react-native-modalize'
import { useFocusEffect } from '@react-navigation/native'
import { useTranslation } from 'react-i18next'
import { theme } from '../../utils/themeColors'
import ThemeContext from '../../ui/ThemeContext/ThemeContext'
import ConfigurationContext from '../../context/Configuration'
import UserContext from '../../context/User'
import { LocationContext } from '../../context/Location'
import { FlashMessage } from '../../ui/FlashMessage/FlashMessage'
import { errorText } from '../../utils/errorText'
import { useRestaurant } from '../../ui/hooks'
import useCartPricing from '../../ui/hooks/useCartPricing'
import analytics from '../../utils/analytics'
import { isOpen } from '../../utils/customFunctions'
import { closedText } from '../../utils/availability'
import { formatScheduledAt } from '../../utils/schedule'
import { populateCart } from '../../utils/populateCart'
import { changeNotes, missingField, orderAddress, orderInstructions, orderItems } from '../../utils/checkoutFlow'
import { savedVoiceUrl } from '../../utils/voiceNote'
import { DEFAULT_RECIPIENT_PHONE, isValidRecipientPhone, loadLastRecipient, normalizeRecipientPhone, saveLastRecipient } from '../../utils/recipient'
import { CheckoutSkeleton } from '../../components/Checkout/CheckoutSkeleton'
import { Instructions } from '../../components/Checkout/Instructions'
import { PaySection } from '../../components/Checkout/PaySection'
import { PromoRow } from '../../components/Checkout/PromoRow'
import { RecipientFields } from '../../components/Checkout/RecipientFields'
import { ScheduleSheet } from '../../components/Checkout/ScheduleSheet'
import { TipRow } from '../../components/Checkout/TipRow'
import { WhenSection, whenText } from '../../components/Checkout/WhenSection'
import { WhereSection } from '../../components/Checkout/WhereSection'
import { WrongAddressModal } from '../../components/Checkout/WrongAddressModal'
import useOrderTime from '../../components/Checkout/useOrderTime'
import usePlaceOrder from '../../components/Checkout/usePlaceOrder'
import PriceSummary from '../../components/Cart/PriceSummary'
import OrderButton from '../../components/Cart/OrderButton'
import OfflineNote from '../../components/OfflineNote/OfflineNote'
import ErrorView from '../../components/ErrorView/ErrorView'
import { AppBar, DText, KeyboardAvoid, SheetRibbon, radius, space, useDastras } from '../../ui/dastras'

const { height: HEIGHT } = Dimensions.get('window')
// The part of the screen each problem belongs to
const PART = { recipient: 'recipient', zone: 'where', address: 'where', landmark: 'where', closed: 'when', run: 'when', time: 'when' }

function Checkout({ navigation }) {
  const Analytics = analytics()
  const configuration = useContext(ConfigurationContext)
  const { isLoggedIn, profile, clearCart, restaurant: cartRestaurant, cart, cartCount, updateCart, isPickup, setIsPickup, instructions, coupon, setCoupon } = useContext(UserContext)
  const themeContext = useContext(ThemeContext)
  const { location } = useContext(LocationContext)
  const { t, i18n } = useTranslation()
  const { c, shadow } = useDastras()
  const inset = useSafeAreaInsets()
  const { loading, data, refetch } = useRestaurant(cartRestaurant)
  const restaurant = data?.restaurant

  const [tip, setTip] = useState(0)
  const [change, setChange] = useState(null)
  const [forOther, setForOther] = useState(false)
  const [recipientName, setRecipientName] = useState('')
  const [recipientPhone, setRecipientPhone] = useState(DEFAULT_RECIPIENT_PHONE)
  const [recipientErrors, setRecipientErrors] = useState({})
  const [lastRecipient, setLastRecipient] = useState(null)
  const [tried, setTried] = useState(null)
  const [wrongAddress, setWrongAddress] = useState(false)
  const [loadingData, setLoadingData] = useState(true)

  const { pricing, quote } = useCartPricing({ tip })
  const time = useOrderTime(quote)
  const { send, sending, isOffline } = usePlaceOrder({
    navigation,
    onWrongAddress: () => setWrongAddress(true),
    // A dish may have run out: the fresh menu shows it in the cart
    onRefused: () => refetch().catch(() => {})
  })

  const { scrollRef, mark, inputRef, scrollToError } = useScrollToError()
  const scheduleRef = useRef(null)

  const zoneBlocked = pricing.deliveryState === 'unavailable'
  // Demo mode: the order goes through with whatever place is active, without the address flow
  const demoPlace = !!(configuration?.enableCustomerDemoMode && location?.latitude && location?.longitude)
  const closed = !!restaurant && !isOpen(restaurant)
  const changeFrom = change === 0 || changeNotes(pricing.total).includes(change) ? change : null

  const hasVoice = !!savedVoiceUrl(profile?.addresses, location?._id)
  // Read again on press: closing time and the 45 minute lead move on while the screen is open
  const findProblem = () => missingField({
    hasVoice,
    forOther,
    recipientOk: !!recipientName.trim() && isValidRecipientPhone(recipientPhone),
    available: !!restaurant?.isAvailable,
    open: isOpen(restaurant),
    scheduled: !!time.chosen,
    zoneBlocked,
    isRun: time.isRun,
    runAt: time.runAt,
    timeTooSoon: time.tooSoon(),
    cartCount: cart.length,
    belowMinimum: pricing.missing > 0,
    isPickup,
    demoPlace,
    location
  })
  // An error stays next to its part until the reason is gone
  const shown = tried && tried === findProblem() ? tried : null
  const closedPickTime = t('dsClosedPickTime', { closed: closedText(restaurant, t) })
  const errors = {
    zone: quote?.message || t('dsNoDelivery'),
    address: t('dsChooseAddress'),
    landmark: t('landmarkRequired'),
    closed: closedPickTime,
    run: t('dsRunNone'),
    time: t(isPickup ? 'dsPickupHint' : 'dsScheduleHint')
  }
  const errorIn = (part) => (PART[shown] === part ? errors[shown] : undefined)

  useFocusEffect(
    useCallback(() => {
      if (Platform.OS === 'android') {
        StatusBar.setBackgroundColor(theme[themeContext.ThemeValue].menuBar)
      }
      StatusBar.setBarStyle(themeContext.ThemeValue === 'Dark' ? 'light-content' : 'dark-content')
    }, [themeContext.ThemeValue])
  )

  useEffect(() => {
    navigation.setOptions({ headerShown: false })
  }, [navigation])

  useEffect(() => {
    Analytics.track(Analytics.events.NAVIGATE_TO_CART)
    loadLastRecipient().then(setLastRecipient)
  }, [])

  useEffect(() => {
    if (!data) return
    didFocus()
  }, [data])

  useEffect(() => {
    if (cart && cartCount > 0 && restaurant && !restaurant.isAvailable) showAvailablityMessage()
  }, [data])

  function showAvailablityMessage() {
    Alert.alert(
      restaurant?.name || '',
      closedText(restaurant, t),
      [
        { text: t('backToRestaurants'), onPress: () => navigation.navigate({ name: 'Main', merge: true, pop: true }), style: 'cancel' },
        { text: t('close'), onPress: () => {}, style: 'cancel' }
      ],
      { cancelable: true }
    )
  }

  async function didFocus() {
    if (navigation.isFocused()) setLoadingData(false)
    try {
      if (cartCount && cart) {
        const transformCart = populateCart(data.restaurant, cart)
        if (navigation.isFocused()) {
          const updatedItems = transformCart.map((item) => item.cartItem)
          if (updatedItems.length === 0) await clearCart()
          await updateCart(updatedItems)
          if (cart.length !== updatedItems.length) FlashMessage({ message: t('itemNotAvailable') })
        }
      }
    } catch (e) {
      FlashMessage({ message: errorText(e, t) })
    }
  }

  function openAddressPicker() {
    if (profile?.addresses && !profile.addresses.length) {
      navigation.navigate('AddNewAddress', { latitude: location?.latitude, longitude: location?.longitude })
    } else {
      navigation.navigate('Addresses', { pick: true })
    }
  }

  function addLandmark() {
    const saved = location?._id ? { id: location._id, label: location.label, deliveryAddress: location.deliveryAddress, details: location.details, latitude: Number(location.latitude), longitude: Number(location.longitude) } : {}
    navigation.navigate('AddNewAddress', { ...saved, askLandmark: true })
  }

  function validate() {
    const problem = findProblem()
    setTried(problem)
    if (forOther) {
      const next = {}
      if (!recipientName.trim()) next.name = t('dsRecipientNameRequired')
      if (!isValidRecipientPhone(recipientPhone)) next.phone = t('dsRecipientPhoneInvalid')
      setRecipientErrors(next)
    }
    if (problem) {
      if (PART[problem]) scrollToError(PART[problem], problem === 'recipient' ? (recipientName.trim() ? 'recipientPhone' : 'recipientName') : PART[problem])
      if (problem === 'unavailable') showAvailablityMessage()
      if (problem === 'cart') FlashMessage({ message: t('validateItems') })
      if (problem === 'address') openAddressPicker()
      if (problem === 'landmark') addLandmark()
      return false
    }
    if (!profile?.phone?.length || !profile?.phoneIsVerified) {
      if (profile?.phone?.length) FlashMessage({ message: t('numberVerificationAlert') })
      navigation.navigate('PhoneNumber', { name: profile?.name, screen: 'Checkout' })
      return false
    }
    return true
  }

  function placeOrder() {
    if (sending || !validate()) return
    const variables = {
      restaurant: cartRestaurant,
      orderInput: orderItems(cart),
      paymentMethod: 'COD',
      couponCode: coupon ? coupon.title : null,
      tipping: pricing.tip,
      taxationAmount: pricing.tax,
      orderDate: new Date(),
      isPickedUp: isPickup,
      deliveryCharges: pricing.delivery,
      instructions: orderInstructions(changeFrom, instructions),
      address: orderAddress({ isPickup, location, merchantCoordinates: restaurant?.location?.coordinates, demo: demoPlace, demoZoneId: configuration?.customerDemoZoneId })
    }
    const scheduledFor = time.toSend()
    if (scheduledFor) variables.scheduledFor = scheduledFor
    if (forOther) {
      variables.recipient = { name: recipientName.trim(), phone: normalizeRecipientPhone(recipientPhone) }
      saveLastRecipient(variables.recipient)
    }
    send(variables)
  }

  const header = (
    <View style={{ paddingTop: inset.top, backgroundColor: c.surface }}>
      <AppBar title={t('titleCheckout')} subtitle={restaurant?.name} onBack={() => navigation.goBack()} backLabel={t('dsBack')} />
      <OfflineNote keys={[`Restaurant:${cartRestaurant}`]} />
    </View>
  )

  if (!restaurant && isOffline) return <ErrorView refetchFunctions={[]} />
  if (!restaurant && (loading || loadingData)) {
    return (
      <View style={[ds.screen, { backgroundColor: c.surface }]}>
        {header}
        <CheckoutSkeleton />
      </View>
    )
  }

  const where = isPickup ? t('dsPickupSelf') : location?.deliveryAddress === 'Current Location' ? t('currentLocation') : location?.deliveryAddress
  const readyWhen = time.scheduledFor
    ? formatScheduledAt(time.scheduledFor, t)
    : !closed && restaurant?.deliveryTime ? formatScheduledAt(Date.now() + restaurant.deliveryTime * 60000, t) : ''

  return (
    <View style={[ds.screen, { backgroundColor: c.surface }]}>
      {header}
      {/* Android does not resize the window for the keyboard; iOS insets the list itself */}
      {!!cart.length && (
        <KeyboardAvoid behavior={Platform.OS === 'android' ? 'padding' : undefined} style={ds.screen}>
          <ScrollView ref={scrollRef} keyboardShouldPersistTaps='handled' automaticallyAdjustKeyboardInsets showsVerticalScrollIndicator={false} contentContainerStyle={ds.content}>
            <View onLayout={mark('where')}>
              <WhereSection
                isPickup={isPickup}
                onTogglePickup={() => setIsPickup(!isPickup)}
                canPickup={!!restaurant?.isAvailable}
                location={location}
                restaurant={restaurant}
                readyWhen={readyWhen}
                onChangeAddress={openAddressPicker}
                onAddLandmark={addLandmark}
                hasVoice={hasVoice}
                error={zoneBlocked && !isPickup ? errors.zone : errorIn('where')}
              />
            </View>
            <View onLayout={mark('recipient')}>
              <RecipientFields
                forOther={forOther}
                onToggle={() => { setForOther((on) => !on); setRecipientErrors({}) }}
                name={recipientName}
                setName={setRecipientName}
                phone={recipientPhone}
                setPhone={setRecipientPhone}
                errors={recipientErrors}
                last={lastRecipient}
                inputRef={inputRef}
                onUseLast={() => { setRecipientName(lastRecipient.name); setRecipientPhone(lastRecipient.phone); setRecipientErrors({}) }}
                t={t}
              />
            </View>
            <View onLayout={mark('when')}>
              <WhenSection
                time={time}
                areaTitle={quote?.areaTitle}
                minutes={restaurant?.deliveryTime}
                closed={closed}
                closedHint={closedPickTime}
                onAsap={() => time.setScheduledFor(null)}
                onPickTime={() => scheduleRef.current?.open()}
                error={errorIn('when')}
              />
            </View>
            {isLoggedIn && profile && (
              <PaySection isPickup={isPickup} total={pricing.total} change={changeFrom} onChange={setChange} transferHint={configuration?.transferEnabled && !isPickup && !restaurant?.ownDelivery} />
            )}
            <Instructions theme={{ isRTL: i18n.dir() === 'rtl' }} title={t('orderComment')} message={instructions} />
            <PromoRow coupon={coupon} setCoupon={setCoupon} discount={pricing.discount} restaurantId={restaurant?._id} />
            {!isPickup && <TipRow tip={tip} onChange={setTip} />}
            <PriceSummary pricing={pricing} message={quote?.message} title={t('paymentSummary')} ownDelivery={restaurant?.ownDelivery} showTip={!isPickup} />
            <View style={{ gap: space[1] }}>
              <DText variant='caption' color='inkMuted'>{t('condition1')}</DText>
              <DText variant='caption' color='inkMuted'>{t('condition2')}</DText>
            </View>
          </ScrollView>
          <View style={[ds.bottom, { backgroundColor: c.surfaceRaised, paddingBottom: Math.max(inset.bottom, space[3]) }, shadow.float]}>
            <DText variant='caption' numberOfLines={3}>{[where, whenText(time, t)].filter(Boolean).join(' · ')}</DText>
            <OrderButton
              pricing={pricing}
              label={t('dsOrder')}
              // The saved prices and hours are not final while the fresh ones are on the way
              loading={sending || loading}
              onPress={placeOrder}
            />
          </View>
        </KeyboardAvoid>
      )}
      <Modalize
        ref={scheduleRef}
        withHandle={false}
        modalHeight={HEIGHT * 0.7}
        modalStyle={{ backgroundColor: c.surfaceRaised, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl }}
        overlayStyle={{ backgroundColor: 'rgba(12, 26, 79, 0.55)' }}
      >
        <View style={ds.sheet}>
          <SheetRibbon />
          <ScheduleSheet
            openingTimes={restaurant?.openingTimes}
            value={time.scheduledFor}
            hint={isPickup ? t('dsPickupHint') : undefined}
            noAsap={closed}
            t={t}
            onApply={(value) => { time.setScheduledFor(value); scheduleRef.current.close() }}
          />
        </View>
      </Modalize>
      <WrongAddressModal modalVisible={wrongAddress} setModalVisible={() => setWrongAddress(false)} handleNavigation={() => { setWrongAddress(false); navigation.navigate('Addresses', { pick: true }) }} />
    </View>
  )
}

const ds = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: space[4], gap: space[5] },
  bottom: { paddingHorizontal: space[4], paddingTop: space[3], gap: space[2] },
  sheet: { padding: space[4], paddingTop: space[6], gap: space[3] }
})

export default Checkout
