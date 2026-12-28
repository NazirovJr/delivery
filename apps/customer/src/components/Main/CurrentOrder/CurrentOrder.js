import React, { useContext } from 'react'
import { StyleSheet, View } from 'react-native'
import { useNavigation } from '@react-navigation/native'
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
import { Card, DText, Icon, radius, space, useDastras } from '../../../ui/dastras'

// The newest active order, or the one waiting for an answer; opens the tracking screen.
function CurrentOrder() {
  const { t } = useTranslation()
  const { c } = useDastras()
  const { activeOrders = [] } = useContext(OrdersContext)
  const configuration = useContext(ConfigurationContext)
  const navigation = useNavigation()
  const now = useFocusedNow()
  const order = activeOrders.find((o) => o.pendingChange) ?? activeOrders[0]
  if (!order) return null

  const name = isErrand(order) ? errandTitle(order, t) : order.restaurant?.name
  const status = orderStatus(order, { now })
  const time = orderTimeLine(order, t, { now })

  return (
    <Card onPress={() => navigation.navigate('OrderDetail', { _id: order._id, order, currencySymbol: configuration.currencySymbol })} style={ds.card}>
      <View style={ds.row}>
        <View style={[ds.icon, { backgroundColor: c.blueSoft }]}>
          <Icon name={status.steps[status.step]?.icon ?? 'document'} size={24} color={c.blue} />
        </View>
        <View style={ds.copy}>
          <DText variant='h3'>{statusTitle(status, t)}</DText>
          {!!order.pendingChange && <DText variant='bodyStrong' color='danger'>{t('orderChangeNeedAnswer')}</DText>}
          {!!time && <DText variant='bodyStrong' color={time.late ? 'danger' : 'ink'}>{time.text}</DText>}
          {!!name && <DText variant='caption' color='inkMuted' numberOfLines={2}>{name}</DText>}
          {activeOrders.length > 1 && <DText variant='caption' color='inkMuted'>{t('dsActiveCount', { count: activeOrders.length })}</DText>}
        </View>
        <Icon name='chevron-right' size={20} color={c.inkMuted} />
      </View>
      {['ASSIGNED', 'PICKED'].includes(order.orderStatus) && <CourierContact order={order} style={{ marginTop: space[3] }} />}
      {!!time?.late && <CallUs order={order} style={{ marginTop: space[3] }} />}
    </Card>
  )
}

const ds = StyleSheet.create({
  card: { marginHorizontal: space[4] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  icon: { width: 48, height: 48, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  copy: { flex: 1, gap: 2 }
})

export default React.memo(CurrentOrder)
