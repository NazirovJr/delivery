import React, { useContext, useEffect, useMemo } from 'react'
import { StyleSheet, View } from 'react-native'
import { useIsFocused, useNavigation } from '@react-navigation/native'
import { useTranslation } from 'react-i18next'

import ConfigurationContext from '../../../context/Configuration'
import OrdersContext from '../../../context/Orders'
import { errandTitle, isErrand } from '../../../utils/errand'
import { orderStatus } from '../../../utils/orderStatus'
import { statusTitle } from '../../../utils/orderStatusText'
import { orderTimeLine } from '../../../utils/orderTime'
import useFocusedNow from '../../../utils/useFocusedNow'
import CallUs from '../../CallUs/CallUs'
import CourierContact from '../../CourierContact/CourierContact'
import LiveDot from '../../LiveDot/LiveDot'
import { Card, DText, Icon, radius, space, useDastras } from '../../../ui/dastras'

const ACTIVE_STATUSES = ['PENDING', 'ACCEPTED', 'ASSIGNED', 'PICKED']
const getItemCount = (items = []) =>
  items.reduce((total, item) => total + (item?.quantity || 0), 0)

// Home "live" card for the newest active order; opens the tracking screen.
const ActiveOrders = ({ onActiveOrdersChange }) => {
  const { t } = useTranslation()
  const { c } = useDastras()
  const { loadingOrders, orders = [] } = useContext(OrdersContext)
  const configuration = useContext(ConfigurationContext)
  const navigation = useNavigation()
  const isFocused = useIsFocused()
  const now = useFocusedNow()

  const activeOrders = useMemo(
    () => orders.filter((order) =>
      ACTIVE_STATUSES.includes(order?.orderStatus) &&
      (order?.paymentStatus === 'PAID' || order?.paymentMethod === 'COD')
    ),
    [orders]
  )

  useEffect(() => {
    onActiveOrdersChange?.(activeOrders.length > 0)
  }, [activeOrders.length, onActiveOrdersChange])

  if (loadingOrders || !activeOrders.length) return null

  const order = activeOrders[0]
  const isPickup = !!order?.isPickedUp
  const status = orderStatus(order, { now })
  const time = orderTimeLine(order, t, { now })
  const errand = isErrand(order)
  const subtitle = time?.text || (errand ? errandTitle(order, t) : order?.restaurant?.name || t('dsLiveTrack'))
  const orderNumber = order?.orderId || order?._id?.slice(-6)
  const address = isPickup
    ? order?.restaurant?.address
    : order?.deliveryAddress?.deliveryAddress || order?.restaurant?.address
  const itemCount = getItemCount(order?.items)
  const extraOrders = activeOrders.length - 1

  const openOrder = () => {
    navigation.navigate('OrderDetail', {
      _id: order._id,
      order,
      currencySymbol: configuration.currencySymbol
    })
  }

  return (
    <Card onPress={openOrder} style={styles.card}>
      <View style={styles.row}>
        <View style={[styles.liveChip, { backgroundColor: c.blueSoft }]}>
          <LiveDot color={c.saffron} animate={isFocused} />
          <DText variant='label' style={{ color: c.blue }}>{t('dsLive')}</DText>
        </View>
        {!!orderNumber && (
          <DText variant='caption' color='inkMuted' numberOfLines={1}>
            #{orderNumber}{extraOrders > 0 ? `  ·  +${extraOrders}` : ''}
          </DText>
        )}
      </View>

      <View style={[styles.row, styles.main]}>
        <View style={[styles.iconTile, { backgroundColor: c.blueSoft }]}>
          <Icon name={status.steps[status.step]?.icon ?? 'document'} size={24} color={c.blue} />
        </View>
        <View style={styles.titleWrap}>
          <DText variant='h3'>{statusTitle(status, t)}</DText>
          <DText variant='caption' color={time?.late ? 'danger' : 'inkMuted'}>{subtitle}</DText>
        </View>
        <Icon name='chevron-right' size={20} color={c.inkMuted} />
      </View>

      <View style={styles.progress}>
        {status.steps.map((_, index) => (
          <View
            key={index}
            style={[styles.segment, { backgroundColor: index <= status.step ? c.saffron : c.line }]}
          />
        ))}
      </View>

      {['ASSIGNED', 'PICKED'].includes(order.orderStatus) && <CourierContact order={order} style={{ marginTop: space[4] }} />}
      {!!time?.late && <CallUs order={order} style={{ marginTop: space[4] }} />}

      <View style={[styles.row, styles.footer, { borderTopColor: c.line }]}>
        <View style={styles.address}>
          <Icon name='pin' size={16} color={c.inkMuted} />
          <DText variant='caption' color='inkMuted' numberOfLines={1} style={styles.addressText}>
            {address || t('dsLiveTrack')}
          </DText>
        </View>
        {itemCount > 0 && (
          <View style={[styles.items, { backgroundColor: c.surfaceSunken }]}>
            <Icon name='bag' size={14} color={c.ink} />
            <DText variant='label'>{t('dsLiveItems', { count: itemCount })}</DText>
          </View>
        )}
      </View>
    </Card>
  )
}

const styles = StyleSheet.create({
  card: { marginHorizontal: space[4], marginTop: space[4] },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[3] },
  liveChip: { flexDirection: 'row', alignItems: 'center', gap: space[2], paddingHorizontal: space[3], paddingVertical: space[1], borderRadius: radius.pill },
  main: { marginTop: space[3] },
  iconTile: { width: 48, height: 48, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  titleWrap: { flex: 1, gap: 2 },
  progress: { flexDirection: 'row', gap: space[1], marginTop: space[4] },
  segment: { flex: 1, height: 6, borderRadius: 3 },
  footer: { marginTop: space[4], paddingTop: space[3], borderTopWidth: StyleSheet.hairlineWidth },
  address: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space[2] },
  addressText: { flex: 1 },
  items: { flexDirection: 'row', alignItems: 'center', gap: space[1], paddingHorizontal: space[2], paddingVertical: 2, borderRadius: radius.pill }
})

export default ActiveOrders
