import React, { useCallback, useContext, useMemo } from 'react'
import { fmtDayMonth, fmtTime } from '@dastras/core'
import { View, FlatList, StyleSheet } from 'react-native'
import { useSubscription } from '@apollo/client'
import gql from 'graphql-tag'
import { subscriptionOrder } from '../../apollo/subscriptions'
import TextError from '../Text/TextError/TextError'
import StarIcon from '../../../src/assets/SVG/imageComponents/starIcon'
import OrdersContext from '../../context/Orders'
import errorText from '../../utils/errorText'
import { useTranslation } from 'react-i18next'
import EmptyView from '../EmptyView/EmptyView'
import { ORDER_STATUS_ENUM } from '../../utils/enums'
import { errandTitle, isErrand } from '../../utils/errand'
import { orderStatus } from '../../utils/orderStatus'
import { statusTitle } from '../../utils/orderStatusText'
import { Button, Card, DText, Spinner, StatusPill, formatPrice, space, useDastras } from '../../ui/dastras'

function EmptyPast() {
  const orderStatusActive = ['PENDING', 'PICKED', 'ACCEPTED', 'ASSIGNED']
  const orderStatusInactive = ['DELIVERED', 'COMPLETED']
  const { orders, loadingOrders, errorOrders } = useContext(OrdersContext)
  const { t } = useTranslation()
  if (loadingOrders) return <Spinner size='small' />
  if (errorOrders && !orders.length) return <TextError text={errorText(errorOrders, t)} />
  const hasActiveOrders = orders.filter((o) => orderStatusActive.includes(o.orderStatus)).length > 0
  const hasPastOrders = orders.filter((o) => orderStatusInactive.includes(o.orderStatus)).length > 0
  if (hasActiveOrders || hasPastOrders) return null
  return <EmptyView title='titleEmptyPastOrders' description='emptyPastOrdersDesc' buttonText='emptyPastOrdersBtn' navigateTo='Discovery' />
}

const PastOrders = ({ navigation, error, pastOrders, onPressReview }) => {
  const { t } = useTranslation()
  const { reFetchOrders, fetchMoreOrdersFunc, networkStatusOrders } = useContext(OrdersContext)
  const renderItem = useCallback(({ item }) => <Item item={item} navigation={navigation} onPressReview={onPressReview} />, [navigation, onPressReview])
  const emptyState = useMemo(() => <EmptyPast />, [])

  // Only blank the screen on the very first load; during pull-to-refresh keep the list mounted.
  if (networkStatusOrders === 1 && !pastOrders.length) return <Spinner size='small' />
  if (error && !pastOrders.length) return <TextError text={errorText(error, t)} />

  return <FlatList data={pastOrders} renderItem={renderItem} keyExtractor={(item) => item._id} ListEmptyComponent={emptyState} contentContainerStyle={ds.list} refreshing={networkStatusOrders === 4} onRefresh={() => networkStatusOrders >= 7 && reFetchOrders()} onEndReached={fetchMoreOrdersFunc} initialNumToRender={6} maxToRenderPerBatch={6} windowSize={6} removeClippedSubviews />
}

const formatDate = (value) => (fmtTime(value) ? `${fmtDayMonth(value)} ${fmtTime(value)}` : '')

const getItems = (items) => items.map((item) => `${item.quantity}× ${item.title}${item.variation.title ? ` (${item.variation.title})` : ''}`).join(', ')

const Item = ({ item, navigation, onPressReview }) => {
  useSubscription(
    gql`
      ${subscriptionOrder}
    `,
    {
      variables: { id: item._id },
      skip: item.orderStatus === ORDER_STATUS_ENUM.DELIVERED
    }
  )
  const { t } = useTranslation()
  const { c } = useDastras()
  const cancelled = item.orderStatus === 'CANCELLED' || item.orderStatus === 'CANCELLEDBYREST'
  const errand = isErrand(item)
  const status = orderStatus(item)

  return (
    <Card
      style={{ gap: space[3] }}
      onPress={() => navigation.navigate('OrderDetail', { _id: item._id, restaurant: item.restaurant, user: item.user })}
    >
      <View style={[ds.row, ds.wrap]}>
        <View style={ds.name}>
          <DText variant='h3' numberOfLines={2}>{errand ? errandTitle(item, t) : item.restaurant.name}</DText>
          <DText variant='caption' color='inkMuted'>{formatDate(cancelled ? item.cancelledAt || item.completionTime : item.deliveredAt)}</DText>
        </View>
        <StatusPill tone={cancelled ? 'danger' : 'blue'} icon={cancelled ? 'close' : 'check'} label={t(status.pill ?? status.title)} />
      </View>
      {cancelled && status.title !== status.pill && <DText variant='bodyStrong'>{statusTitle(status, t)}</DText>}
      <DText variant='caption' color='inkMuted' numberOfLines={2}>{errand ? item.errandDetails : getItems(item.items)}</DText>
      <View style={[ds.row, ds.wrap, { justifyContent: 'space-between' }]}>
        <DText variant='price'>{formatPrice(parseFloat(errand ? item.amountToCollect : item.orderAmount))}</DText>
        {!errand && <Button variant='secondary' size='sm' label={t('dsRRepeat')} onPress={() => navigation.navigate('Reorder', { item })} />}
      </View>
      {!cancelled && !errand && (
        <View style={[ds.row, ds.wrap, ds.rate, { borderTopColor: c.line }]}>
          <DText variant='caption' color='inkMuted'>{t('tapToRate')}</DText>
          <View style={{ flexDirection: 'row' }}>
            {[1, 2, 3, 4, 5].map((index) => (
              <StarIcon label={`${t('dsRate')} ${index}`} disabled={Boolean(item?.review)} key={`star-icon-${index}`} isFilled={index <= item?.review?.rating} onPress={() => onPressReview(item, index)} />
            ))}
          </View>
        </View>
      )}
      {!cancelled && item.canRate?.includes('RIDER') && !!item.rider && (
        <Button variant='secondary' size='sm' icon='scooter' label={t('rtRateCourier')} onPress={() => onPressReview(item, 0)} />
      )}
    </Card>
  )
}

const ds = StyleSheet.create({
  list: { padding: space[4], gap: space[3] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  wrap: { flexWrap: 'wrap' },
  name: { flexGrow: 1, flexShrink: 1, flexBasis: 140 },
  rate: { justifyContent: 'space-between', borderTopWidth: 1, paddingTop: space[3] }
})

export default React.memo(PastOrders)
