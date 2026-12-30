import { View, ScrollView, StyleSheet } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import React, { useContext, useEffect, useState, useRef, useCallback, useMemo } from 'react'
import Spinner from '../../components/Spinner/Spinner'
import MapView, { Marker, Polyline, PROVIDER_DEFAULT } from 'react-native-maps'
import ThemeContext from '../../ui/ThemeContext/ThemeContext'
import { theme } from '../../utils/themeColors'
import CustomerMarker from '../../assets/SVG/customer-marker'
import RiderMarker from '../../assets/SVG/rider-marker'
import RestaurantMarker from '../../assets/SVG/restaurant-marker'
import OrdersContext from '../../context/Orders'
import { mapStyle } from '../../utils/mapStyle'
import darkMapStyle from '../../utils/DarkMapStyles'
import { useTranslation } from 'react-i18next'
import { useNavigation, useFocusEffect } from '@react-navigation/native'
import { ORDER_STATUS_ENUM } from '../../utils/enums'
import { CancelModal } from '../../components/OrderDetail/CancelModal'
import { gql, useQuery, useSubscription } from '@apollo/client'
import { subscriptionOrder, subscriptionNewMessage, subscriptionOrderTracking } from '../../apollo/subscriptions'
import { order as orderQuery, orderTracking } from '../../apollo/queries'
import { useUserContext } from '../../context/User'
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake'

import useNetworkStatus from '../../utils/useNetworkStatus'
import { mapsAvailable, useOnReconnect } from '@dastras/core'
import ErrorView from '../../components/ErrorView/ErrorView'
import OfflineNote from '../../components/OfflineNote/OfflineNote'
import { useMultivendorTheme } from '../../ui/designSystem'
import CourierContact from '../../components/CourierContact/CourierContact'
import CallUs from '../../components/CallUs/CallUs'
import { PickupPlace } from '../../components/Checkout/PickupPlace'
import TransferPayment from '../../components/TransferPayment/TransferPayment'
import { canTransfer, paidByTransfer, transferNotice } from '../../utils/payment'
import ConfigurationContext from '../../context/Configuration'
import { callNumber } from '../../utils/callNumber'
import { AppBar, Button, Card, DText, Icon, IconButton, OptionRow, OrderTracker, SectionHead, SheetRibbon, formatPrice, radius, space, useDastras } from '../../ui/dastras'
import { canCancel, cancelReason, isCancelledOrder, lateCancelKey } from '../../utils/orderCancel'
import useCancelOrder from './useCancelOrder'
import CancelledActions from '../../components/OrderDetail/CancelledActions'
import { decodePolyline, trimPolylineToRider } from '../../utils/polyline'
import { errandAmountText, errandTitle, isErrand } from '../../utils/errand'
import { orderStatus } from '../../utils/orderStatus'
import { statusSteps } from '../../utils/orderStatusText'
import { orderTimeLine } from '../../utils/orderTime'
import useFocusedNow from '../../utils/useFocusedNow'
import OrderForecast from '../../components/OrderDetail/OrderForecast'
import OrderChangeCard from '../../components/OrderDetail/OrderChangeCard'

const ORDER = gql`
  ${orderQuery}
`
const SUBSCRIPTION_ORDER = gql`
  ${subscriptionOrder}
`

const SUBSCRIPTION_NEW_MESSAGE = gql`
  ${subscriptionNewMessage}
`
const ORDER_TRACKING = gql`
  ${orderTracking}
`
const SUBSCRIPTION_ORDER_TRACKING = gql`
  ${subscriptionOrderTracking}
`

const ORDER_STATUS_RANK = {
  [ORDER_STATUS_ENUM.PENDING]: 1,
  [ORDER_STATUS_ENUM.ACCEPTED]: 2,
  [ORDER_STATUS_ENUM.ASSIGNED]: 3,
  [ORDER_STATUS_ENUM.PICKED]: 4,
  [ORDER_STATUS_ENUM.DELIVERED]: 5,
  [ORDER_STATUS_ENUM.COMPLETED]: 6,
  [ORDER_STATUS_ENUM.CANCELLED]: 7,
  [ORDER_STATUS_ENUM.CANCELLEDBYREST]: 7
}

function mergeOrderState(current, incoming) {
  if (!current) return incoming ?? null
  if (!incoming) return current

  const currentRank = ORDER_STATUS_RANK[current?.orderStatus] ?? 0
  const incomingRank = ORDER_STATUS_RANK[incoming?.orderStatus] ?? 0

  if (incomingRank < currentRank) {
    return {
      ...incoming,
      ...current
    }
  }

  return {
    ...current,
    ...incoming
  }
}

function Notice({ icon, tone, text, children }) {
  const { c } = useDastras()
  const bg = { blue: c.blueSoft, saffron: c.saffronSoft, danger: c.dangerSoft }[tone]
  return (
    <View style={[ds.notice, { backgroundColor: bg }]} accessibilityRole='alert'>
      <View style={ds.noticeRow}>
        <Icon name={icon} size={22} color={tone === 'danger' ? c.danger : c.ink} />
        <DText variant='bodyStrong' style={{ flex: 1 }}>{text}</DText>
      </View>
      {children}
    </View>
  )
}

function OrderDetail(props) {
  const { t, i18n } = useTranslation()
  const id = props?.route.params ? props?.route.params?._id || props?.route.params?.id : null
  const orderData = props?.route.params ? props?.route.params?.order : null
  const { orders, reFetchOrders } = useContext(OrdersContext)
  const themeContext = useContext(ThemeContext)
  const configuration = useContext(ConfigurationContext)
  const { tokens } = useMultivendorTheme()
  const currentTheme = {
    isRTL: i18n.dir() === 'rtl',
    ...theme[themeContext.ThemeValue],
    ...tokens
  }
  const navigation = useNavigation()
  const { c, shadow } = useDastras()
  const insets = useSafeAreaInsets()
  const mapView = useRef(null)
  const { isConnected: connect } = useNetworkStatus()

  let order = orders?.find((o) => {
    return o?._id === id
  })

  if (!order) {
    order = orderData
  }

  // Opened from a push or a link: the order may be older than the loaded pages of the lists
  const { data: singleData, error: singleError, refetch: refetchSingle } = useQuery(ORDER, {
    variables: { id },
    skip: !id || !!order,
    fetchPolicy: 'cache-and-network',
    returnPartialData: false
  })
  useOnReconnect(() => {
    if (singleError) refetchSingle().catch(() => {})
  })
  if (!order) {
    order = singleData?.order
  }

  // When an order becomes DELIVERED, the active and past order lists refetch
  // separately (see OrdersContext subscription). There is a brief window where
  // the order is absent from BOTH lists, which previously made `order`
  // undefined and crashed the destructuring below ("Order not found"). Keep the
  // last successfully resolved order so the screen stays stable across that gap.
  const lastKnownOrderRef = useRef(null)
  const [screenOrder, setScreenOrder] = useState(order ?? orderData ?? null)
  if (order) {
    lastKnownOrderRef.current = order
  } else if (lastKnownOrderRef.current) {
    order = lastKnownOrderRef.current
  }

  useEffect(() => {
    if (order) {
      setScreenOrder((current) => mergeOrderState(current, order))
    }
  }, [order])

  useSubscription(SUBSCRIPTION_ORDER, {
    variables: { id },
    skip: !id,
    onSubscriptionData: ({ subscriptionData }) => {
      const updatedOrder = subscriptionData?.data?.subscriptionOrder
      if (!updatedOrder) return
      setScreenOrder((current) => mergeOrderState(current, updatedOrder))
      lastKnownOrderRef.current = mergeOrderState(lastKnownOrderRef.current, updatedOrder)
    }
  })

  // Unread rider-chat indicator for the "Let's Chat with rider" card.
  const { profile } = useUserContext()
  const [hasUnreadMessage, setHasUnreadMessage] = useState(false)

  useSubscription(SUBSCRIPTION_NEW_MESSAGE, {
    variables: { order: id },
    skip: !id,
    onSubscriptionData: ({ subscriptionData }) => {
      const msg = subscriptionData?.data?.subscriptionNewMessage
      if (!msg) return
      // Flag only messages from the rider, not the customer's own.
      if (msg.user?.id !== profile?._id) setHasUnreadMessage(true)
    }
  })

  // Returning to this screen (e.g. after reading the chat) clears the flag.
  useFocusEffect(
    useCallback(() => {
      setHasUnreadMessage(false)
    }, [])
  )

  order = mergeOrderState(order, screenOrder)
  const cancel = useCancelOrder(id, (fresh) => {
    if (fresh) setScreenOrder((current) => mergeOrderState(current, fresh))
  })
  const [isTrackingFocused, setIsTrackingFocused] = useState(false)
  const [tracking, setTracking] = useState(null)
  const [transferOpen, setTransferOpen] = useState(false)
  const now = useFocusedNow()

  useFocusEffect(
    useCallback(() => {
      setIsTrackingFocused(true)
      return () => setIsTrackingFocused(false)
    }, [])
  )

  const trackingEnabled = isTrackingFocused && [ORDER_STATUS_ENUM.ASSIGNED, ORDER_STATUS_ENUM.PICKED].includes(order?.orderStatus) && Boolean(id)
  const { data: initialTrackingData } = useQuery(ORDER_TRACKING, {
    variables: { id },
    skip: !trackingEnabled,
    fetchPolicy: 'network-only'
  })

  useEffect(() => {
    if (initialTrackingData?.orderTracking) {
      setTracking(initialTrackingData.orderTracking)
    }
  }, [initialTrackingData])

  useSubscription(SUBSCRIPTION_ORDER_TRACKING, {
    variables: { id },
    skip: !trackingEnabled,
    onSubscriptionData: ({ subscriptionData }) => {
      const update = subscriptionData?.data?.subscriptionOrderTracking
      if (update) setTracking(update)
    }
  })

  const eta = tracking?.eta || order?.eta
  const riderLocation = tracking?.riderLocation || null
  const routeCoordinates = useMemo(() => {
    const decoded = decodePolyline(eta?.encodedPolyline)
    return trimPolylineToRider(decoded, riderLocation)
  }, [eta?.encodedPolyline, riderLocation])

  useEffect(() => {
    if (!mapView.current || routeCoordinates.length < 2) return
    mapView.current.fitToCoordinates(routeCoordinates, {
      edgePadding: { top: 48, right: 36, bottom: 48, left: 36 },
      animated: true
    })
  }, [routeCoordinates])

  const openedCourierChatRef = useRef(false)

  useEffect(() => {
    const shouldOpenCourierChat = props?.route.params?.openCourierChat === true || props?.route.params?.chat === 'courier'
    if (shouldOpenCourierChat && !openedCourierChatRef.current && order?.rider) {
      openedCourierChatRef.current = true
      navigation.navigate('ChatWithRider', {
        id,
        orderNo: order.orderId,
        total: order.orderAmount,
        riderPhone: order.rider.phone
      })
    }
  }, [id, navigation, order?.orderAmount, order?.orderId, order?.rider, props?.route.params?.chat, props?.route.params?.openCourierChat])

  useEffect(() => {
    props?.navigation.setOptions({ headerShown: false })
  }, [props?.navigation])

  // Keep the screen awake only while the order is in active transit so a user
  // tracking a delivery doesn't have the screen sleep. Replaces the app-wide
  // useKeepAwake() that kept the screen on for every screen and drained the
  // battery (PERF-011).
  useEffect(() => {
    const isActiveTransit = [ORDER_STATUS_ENUM.ASSIGNED, ORDER_STATUS_ENUM.PICKED].includes(order?.orderStatus)
    if (isActiveTransit) {
      activateKeepAwakeAsync('order-tracking')
    } else {
      deactivateKeepAwake('order-tracking')
    }
    return () => {
      deactivateKeepAwake('order-tracking')
    }
  }, [order?.orderStatus])

  if (!order && (!id || singleError?.graphQLErrors?.length)) {
    return (
      <View style={{ flex: 1, backgroundColor: c.surface, paddingTop: insets.top }}>
        <AppBar title={t('dsOrderNotFound')} onBack={() => navigation.goBack()} backLabel={t('dsBack')} />
        <View style={ds.notFound}>
          <Icon name='search' size={40} color={c.inkMuted} />
          <DText align='center'>{t('dsOrderNotFoundText')}</DText>
          <Button variant='primary' size='lg' block label={t('dsOrderNotFoundAll')} onPress={() => navigation.navigate({ name: 'Main', params: { screen: 'Orders' }, pop: true })} />
        </View>
      </View>
    )
  }
  if (!order && (singleError || !connect)) {
    return <ErrorView refetchFunctions={[refetchSingle, reFetchOrders]} errorMessage={connect ? t('orderLoadError') : undefined} />
  }

  // Order still resolving (e.g. mid-refetch after status change) — show the
  // spinner instead of crashing on the destructuring below.
  if (!order) {
    return <Spinner backColor={currentTheme.themeBackground} spinnerColor={currentTheme.main} />
  }

  const { restaurant, deliveryAddress, items, tipping: tip, taxationAmount: tax, orderAmount: total, deliveryCharges, discountAmount } = order

  const subTotal = total - tip - tax - deliveryCharges + (discountAmount || 0)
  const errand = isErrand(order)
  const payNotice = transferNotice(order)
  const payingByTransfer = transferOpen && canTransfer(order)
  const pickupCoordinates = errand ? order?.pickupLocation?.coordinates : restaurant?.location?.coordinates

  const status = order?.orderStatus
  const isCancelled = isCancelledOrder(order)
  const reasonLine = cancelReason(order, t)
  const lateKey = lateCancelKey(order)
  const callNote = lateKey ? t(lateKey) : undefined
  const isDone = [ORDER_STATUS_ENUM.DELIVERED, ORDER_STATUS_ENUM.COMPLETED].includes(status)
  const showMap = mapsAvailable() && !!order?.rider && [ORDER_STATUS_ENUM.ASSIGNED, ORDER_STATUS_ENUM.PICKED].includes(status)
  const noAnswer = order?.noAnswerAt && !isDone && !isCancelled
  const currentStatus = orderStatus(order, { now, riderLocation: trackingEnabled ? riderLocation : undefined })
  const late = !!orderTimeLine(order, t, { now, eta })?.late
  const itemsCount = items?.reduce((sum, item) => sum + item.quantity, 0) ?? 0
  const itemPrice = (item) => item.variation.price + (item.addons || []).reduce((sum, addon) => sum + addon.options.reduce((acc, option) => acc + (option.price || 0), 0), 0)
  return (
    <View style={{ flex: 1, backgroundColor: c.surface, paddingTop: insets.top }}>
      <AppBar
        title={`${t('dsROrderNo')} ${order?.orderId ?? ''}`}
        subtitle={errand ? errandTitle(order, t) : `${restaurant?.name ?? ''} · ${itemsCount}`}
        onBack={() => navigation.goBack()}
        backLabel={t('dsBack')}
        actions={<IconButton icon='chat' label={t('help')} onPress={() => navigation.navigate('Help', { order })} />}
      />
      <OfflineNote keys={[`Order:${id}`, 'GetUsersActiveOrders', 'GetUsersPastOrders']} />
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + space[6] }} showsVerticalScrollIndicator={false} overScrollMode='never'>
        <OrderChangeCard order={order} />
        {showMap && (
          <View style={ds.map}>
            <MapView
              ref={(ref) => (mapView.current = ref)}
              style={StyleSheet.absoluteFill}
              showsUserLocation={false}
              initialRegion={{
                latitude: +deliveryAddress?.location?.coordinates[1],
                longitude: +deliveryAddress?.location?.coordinates[0],
                latitudeDelta: 0.0922,
                longitudeDelta: 0.0421
              }}
              zoomEnabled
              zoomControlEnabled
              rotateEnabled={false}
              customMapStyle={themeContext.ThemeValue === 'Dark' ? darkMapStyle : mapStyle}
              userInterfaceStyle={themeContext.ThemeValue === 'Dark' ? 'dark' : 'light'}
              provider={PROVIDER_DEFAULT}
            >
              <Marker coordinate={{ latitude: +deliveryAddress?.location?.coordinates[1], longitude: +deliveryAddress?.location?.coordinates[0] }}>
                <CustomerMarker />
              </Marker>
              {!!pickupCoordinates?.length && (
                <Marker coordinate={{ latitude: +pickupCoordinates[1], longitude: +pickupCoordinates[0] }}>
                  <RestaurantMarker />
                </Marker>
              )}
              {routeCoordinates.length > 1 && <Polyline coordinates={routeCoordinates} strokeWidth={5} strokeColor={c.blue} />}
              {riderLocation && (
                <Marker coordinate={{ latitude: riderLocation.latitude, longitude: riderLocation.longitude }}>
                  <RiderMarker />
                </Marker>
              )}
            </MapView>
          </View>
        )}
        <View style={[ds.sheet, shadow.float, { backgroundColor: c.surfaceRaised, marginTop: showMap ? -space[6] : space[2] }]}>
          <SheetRibbon />
          <OrderForecast order={order} status={currentStatus} eta={eta} now={now} callNote={callNote} />

          {!!reasonLine && <Notice icon='close' tone='danger' text={reasonLine} />}
          {!!noAnswer && (
            <Notice icon='phone' tone='danger' text={t('dsCourierNoAnswer')}>
              {!!order?.rider?.phone && <Button variant='primary' size='sm' icon='phone' label={t('dsRCallCourier')} onPress={() => callNumber(order.rider.phone)} />}
            </Notice>
          )}

          {!isDone && !isCancelled && (
            <CourierContact order={order} total={total} unread={hasUnreadMessage} onOpenChat={() => setHasUnreadMessage(false)} style={{ marginTop: space[4] }} />
          )}

          {!isCancelled && <View style={{ marginTop: space[5] }}><OrderTracker steps={statusSteps(currentStatus, t)} current={currentStatus.step} /></View>}
        </View>

        <CancelledActions order={order} navigation={navigation} style={ds.section} />

        {order.isPickedUp && !isDone && !isCancelled && (
          <View style={ds.section}>
            <SectionHead title={t('dsPickupWhere')} />
            <PickupPlace restaurant={restaurant} noCall />
          </View>
        )}

        {!late && <CallUs order={order} note={callNote} style={ds.section} />}

        <View style={ds.section}>
          <SectionHead title={t('dsRYourOrder')} />
          {errand
            ? (
              <Card style={{ gap: space[2] }}>
                <DText variant='bodyStrong'>{order.errandDetails}</DText>
                {!!order.pickupAddress && <DText color='inkMuted'>{t('errandPickup', { address: order.pickupAddress })}</DText>}
                <View style={[ds.divider, { backgroundColor: c.line }]} />
                <DText variant='bodyStrong'>{errandAmountText(order, t)}</DText>
                {order.kind === 'PARCEL' && order.payer === 'RECIPIENT' && <DText color='inkMuted'>{t('errandRecipientPays')}</DText>}
                {order.kind === 'SHOPPING' && order.purchaseAmount == null && !paidByTransfer(order) && <DText variant='caption' color='inkMuted'>{t('errandCashNote')}</DText>}
              </Card>
              )
            : (
          <Card style={{ gap: space[3] }}>
            {items?.map((item) => (
              <View key={item._id} style={ds.line}>
                <DText variant='bodyStrong' style={{ flex: 1 }} numberOfLines={2}>{`${item.quantity} × ${item.title}${item.variation?.title ? ` (${item.variation.title})` : ''}`}</DText>
                <DText variant='bodyStrong'>{formatPrice(itemPrice(item) * item.quantity)}</DText>
              </View>
            ))}
            <View style={[ds.divider, { backgroundColor: c.line }]} />
            <View style={ds.line}>
              <DText color='inkMuted'>{t('dsDishes')}</DText>
              <DText>{formatPrice(subTotal)}</DText>
            </View>
            {!order.isPickedUp && (
              <View style={ds.line}>
                <DText color='inkMuted'>{t('dsDelivery')}</DText>
                <DText>{order?.deliverySubsidy > 0 ? t('dsFree') : formatPrice(deliveryCharges)}</DText>
              </View>
            )}
            {!!order?.deliveryAreaTitle && <DText variant='caption' color='inkMuted'>{t('dsDeliveryArea', { area: order.deliveryAreaTitle })}</DText>}
            {discountAmount ? <View style={ds.line}><DText color='inkMuted'>{t('voucherDiscount')}</DText><DText>{`−${formatPrice(discountAmount)}`}</DText></View> : null}
            <View style={ds.line}>
              <DText variant='h3'>{t('dsTotal')}</DText>
              <DText variant='price'>{formatPrice(total)}</DText>
            </View>
          </Card>
              )}
          {!!order.instructions && <Card style={{ marginTop: space[3] }}><DText variant='caption' color='inkMuted'>{order.instructions}</DText></Card>}
        </View>

        {((!order.isPickedUp && !!deliveryAddress?.deliveryAddress) || !!order.recipientPhone) && (
          <View style={ds.section}>
            <SectionHead title={t(order.isPickedUp ? 'dsRecipient' : 'dsWhere')} />
            <Card style={{ gap: space[1] }}>
              {!order.isPickedUp && <DText variant='bodyStrong'>{deliveryAddress?.deliveryAddress}</DText>}
              {!order.isPickedUp && !!deliveryAddress?.details && <DText color='inkMuted'>{deliveryAddress.details}</DText>}
              {!!order.recipientPhone && <DText>{`${order.isPickedUp ? '' : `${t('dsRecipient')}: `}${[order.recipientName, order.recipientPhone].filter(Boolean).join(', ')}`}</DText>}
            </Card>
          </View>
        )}

        {(!isCancelled || !!payNotice) && <View style={ds.section}>
          <SectionHead title={t('dsRPayment')} />
          {!isCancelled && !paidByTransfer(order) && <OptionRow icon='cash' title={t(order.kind === 'PARCEL' ? 'errandCashCourier' : 'dsCashCourier')} checked={!payingByTransfer} hideControl onPress={payingByTransfer ? () => setTransferOpen(false) : undefined} />}
          {!!payNotice && <Notice icon={payNotice.icon} tone={payNotice.tone} text={payNotice.lines.map(([key, sum]) => t(key, { sum: formatPrice(sum) })).join('. ')} />}
          {canTransfer(order) && <TransferPayment configuration={configuration} amount={Number(total)} deliveryOnly={order.kind === 'SHOPPING'} open={payingByTransfer} onToggle={() => setTransferOpen((v) => !v)} style={{ marginTop: space[3] }} />}
        </View>}

        {canCancel(order) && (
          <View style={ds.section}>
            <Button variant='danger' block label={t('cancelOrder')} disabled={!connect} onPress={cancel.toggle} />
            {!connect && <DText variant='caption' color='inkMuted' align='center'>{t('networkError')}</DText>}
          </View>
        )}
        <View style={ds.section}>
          <Button variant='quiet' block label={t('cmpButton')} onPress={() => navigation.navigate('Complaint', { orderId: order?._id, hasRider: !!order?.rider })} />
        </View>
      </ScrollView>
      <CancelModal modalVisible={cancel.visible && !isCancelled} setModalVisible={cancel.toggle} cancelOrder={cancel.cancelOrder} loading={cancel.loading} />
    </View>
  )
}

const ds = StyleSheet.create({
  notFound: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space[4], padding: space[5] },
  map: { height: 270, marginHorizontal: space[4], borderRadius: radius.lg, overflow: 'hidden' },
  sheet: { borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, borderRadius: radius.lg, padding: space[5], paddingTop: space[6], overflow: 'hidden' },
  notice: { marginTop: space[4], padding: space[3], borderRadius: radius.md, gap: space[3] },
  noticeRow: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  section: { paddingHorizontal: space[4], marginTop: space[5] },
  line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[3] },
  divider: { height: 1 }
})

export default OrderDetail
