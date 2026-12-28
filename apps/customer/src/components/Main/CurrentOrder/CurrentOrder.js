import React, { useContext } from 'react'
import { StyleSheet, View } from 'react-native'
import { useNavigation } from '@react-navigation/native'
import { useTranslation } from 'react-i18next'
import ConfigurationContext from '../../../context/Configuration'
import OrdersContext from '../../../context/Orders'
import { getOrderMarkKey } from '../../../utils/customFunctions'
import { formatScheduledAt, isWaitingScheduled } from '../../../utils/schedule'
import { errandStatusText, errandTitle, isErrand } from '../../../utils/errand'
import CourierContact from '../../CourierContact/CourierContact'
import { Card, DText, Icon, radius, space, useDastras } from '../../../ui/dastras'

const getStatusKey = ({ orderStatus, isPickedUp }) => {
  if (orderStatus === 'PICKED' || orderStatus === 'ON_ROUTE') return isPickedUp ? 'dsLiveReady' : 'dsROnWay'
  if (orderStatus === 'ASSIGNED' && !isPickedUp) return 'dsLiveRider'
  if (orderStatus === 'ACCEPTED' || orderStatus === 'ASSIGNED') return 'dsRPreparing'
  return 'dsRPlaced'
}

const getStatusText = (order, t) => {
  const mark = getOrderMarkKey(order)
  return (!mark && isErrand(order) && errandStatusText(order, t)) || t(mark ?? getStatusKey(order))
}

// The newest active order; opens the tracking screen.
function CurrentOrder() {
  const { t } = useTranslation()
  const { c } = useDastras()
  const { activeOrders = [] } = useContext(OrdersContext)
  const configuration = useContext(ConfigurationContext)
  const navigation = useNavigation()
  const order = activeOrders[0]
  if (!order) return null

  const name = isErrand(order) ? errandTitle(order, t) : order.restaurant?.name
  const subtitle = isWaitingScheduled(order) ? t('dsDeliverWhen', { when: formatScheduledAt(order.scheduledFor, t) }) : name

  return (
    <Card onPress={() => navigation.navigate('OrderDetail', { _id: order._id, order, currencySymbol: configuration.currencySymbol })} style={ds.card}>
      <View style={ds.row}>
        <View style={[ds.icon, { backgroundColor: c.blueSoft }]}>
          <Icon name={order.isPickedUp ? 'bag' : 'scooter'} size={24} color={c.blue} />
        </View>
        <View style={ds.copy}>
          <DText variant='h3'>{getStatusText(order, t)}</DText>
          {!!subtitle && <DText variant='caption' color='inkMuted' numberOfLines={2}>{subtitle}</DText>}
          {activeOrders.length > 1 && <DText variant='caption' color='inkMuted'>{t('dsActiveCount', { count: activeOrders.length })}</DText>}
        </View>
        <Icon name='chevron-right' size={20} color={c.inkMuted} />
      </View>
      {['ASSIGNED', 'PICKED'].includes(order.orderStatus) && <CourierContact order={order} style={{ marginTop: space[3] }} />}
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
