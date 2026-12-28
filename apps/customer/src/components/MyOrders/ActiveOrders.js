import React, { useCallback, useContext, useMemo, useState, useEffect } from 'react'
import { View, FlatList, StyleSheet } from 'react-native'
import { useSubscription } from '@apollo/client'
import gql from 'graphql-tag'
import { subscriptionOrder } from '../../apollo/subscriptions'
import TextError from '../Text/TextError/TextError'
import { useTranslation } from 'react-i18next'
import OrdersContext from '../../context/Orders'
import errorText from '../../utils/errorText'
import { calulateRemainingTime, getOrderMarkKey } from '../../utils/customFunctions'
import { formatScheduledAt, isWaitingScheduled } from '../../utils/schedule'
import { errandAmountText, errandStatusText, errandTitle, isErrand } from '../../utils/errand'
import EmptyView from '../EmptyView/EmptyView'
import CourierContact from '../CourierContact/CourierContact'
import { Card, DText, Spinner, StatusPill, formatPrice, space, useDastras } from '../../ui/dastras'

const ActiveOrders = ({ navigation, error, activeOrders }) => {
  const { t } = useTranslation()
  const { reFetchOrders, networkStatusActiveOrders } = useContext(OrdersContext)

  const renderItem = useCallback(({ item }) => <Item item={item} navigation={navigation} />, [navigation])
  const emptyState = useMemo(() => <EmptyView title='titleEmptyActiveOrders' description='emptyActiveOrdersDesc' buttonText='emptyActiveOrdersBtn' navigateTo='Discovery' />, [])

  // Spinner only on the first load; during pull-to-refresh keep the list mounted.
  if (networkStatusActiveOrders === 1 && !activeOrders.length) return <Spinner size='small' />
  if (error && !activeOrders.length) return <TextError text={errorText(error, t)} />

  return <FlatList data={activeOrders} renderItem={renderItem} keyExtractor={(item) => item._id} ListEmptyComponent={emptyState} contentContainerStyle={ds.list} refreshing={networkStatusActiveOrders === 4} onRefresh={() => networkStatusActiveOrders >= 7 && reFetchOrders()} initialNumToRender={4} maxToRenderPerBatch={4} windowSize={5} removeClippedSubviews />
}

const getItems = (items) => items?.map((item) => `${item.quantity}× ${item.title}${item.variation.title ? ` (${item.variation.title})` : ''}`).join('\n')

const STATUS_LABEL = { PENDING: 'dsRPlaced', ACCEPTED: 'dsRPreparing', ASSIGNED: 'dsRPreparing', PICKED: 'dsROnWay' }

const Item = ({ item, navigation }) => {
  const [remainingTimeState, setRemainingTimeState] = useState(calulateRemainingTime(item))
  const { t } = useTranslation()
  const { c } = useDastras()
  const waiting = isWaitingScheduled(item)
  const errand = isErrand(item)

  useSubscription(
    gql`
      ${subscriptionOrder}
    `,
    { variables: { id: item._id } }
  )

  useEffect(() => {
    const intervalId = setInterval(() => {
      const updatedTime = calulateRemainingTime(item)
      setRemainingTimeState(updatedTime)
      if (updatedTime <= 0) clearInterval(intervalId)
    }, 1000)
    return () => clearInterval(intervalId)
  }, [item])

  return (
    <Card onPress={() => navigation.navigate('OrderDetail', { _id: item?._id })} style={{ gap: space[3] }}>
      <View style={ds.row}>
        <View style={{ flex: 1 }}>
          {!!item.scheduledFor && <DText variant='h3'>{t('dsDeliverWhen', { when: formatScheduledAt(item.scheduledFor, t) })}</DText>}
          {waiting
            ? <DText variant='caption' color='inkMuted'>{t('dsTrkScheduled')}</DText>
            : (
              <>
                <DText variant='caption' color='inkMuted'>{t('estimatedDeliveryTime')}</DText>
                <DText variant='h2'>{remainingTimeState}–{remainingTimeState + 5} {t('mins')}</DText>
              </>
              )}
        </View>
        <StatusPill tone={item.orderStatus === 'PICKED' ? 'saffron' : 'blue'} icon={item.orderStatus === 'PICKED' ? 'scooter' : 'clock'} label={(errand && !getOrderMarkKey(item) && errandStatusText(item, t)) || t(getOrderMarkKey(item) ?? STATUS_LABEL[item.orderStatus] ?? 'dsRPlaced')} />
      </View>
      <View style={[ds.divider, { backgroundColor: c.line }]} />
      <View style={ds.row}>
        <View style={{ flex: 1 }}>
          <DText variant='h3' numberOfLines={1}>{errand ? errandTitle(item, t) : item?.restaurant?.name}</DText>
          <DText variant='caption' color='inkMuted' numberOfLines={3}>{errand ? item.errandDetails : getItems(item.items)}</DText>
          {errand && <DText variant='caption' color='inkMuted' numberOfLines={2}>{errandAmountText(item, t)}</DText>}
        </View>
        {!errand && <DText variant='price'>{formatPrice(parseFloat(item.orderAmount))}</DText>}
      </View>
      {['ASSIGNED', 'PICKED'].includes(item.orderStatus) && <CourierContact order={item} />}
    </Card>
  )
}

const ds = StyleSheet.create({
  list: { padding: space[4], gap: space[3] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  divider: { height: 1 }
})

export default React.memo(ActiveOrders)
