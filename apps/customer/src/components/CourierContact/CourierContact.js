import React from 'react'
import { StyleSheet, View } from 'react-native'
import { useNavigation } from '@react-navigation/native'
import { useTranslation } from 'react-i18next'
import { callNumber } from '../../utils/callNumber'
import { storeCall } from '../../utils/storeCall'
import { DText, Icon, IconButton, radius, space, useDastras } from '../../ui/dastras'

// Courier row with chat and call; renders nothing until a courier has the order. The venue's own courier: a call to the venue only.
const CourierContact = ({ order, total, unread = false, onOpenChat, style }) => {
  const { t } = useTranslation()
  const { c } = useDastras()
  const navigation = useNavigation()
  const rider = order?.rider
  const rating = order?.riderRating
  if (order?.ownDelivery) {
    const call = storeCall(order)
    return (
      <View style={[styles.row, { backgroundColor: c.saffronSoft }, style]}>
        <View style={[styles.avatar, { backgroundColor: c.saffron }]}>
          <Icon name='scooter' size={22} color={c.onSaffron} />
        </View>
        <View style={styles.name}>
          <DText variant='bodyStrong'>{t('dsOwnCourier')}</DText>
        </View>
        {!!call && <IconButton icon='phone' variant='blue' label={t(call.labelKey)} onPress={() => callNumber(call.phone)} />}
      </View>
    )
  }
  if (!rider) return null

  const openChat = () => {
    onOpenChat?.()
    navigation.navigate('ChatWithRider', { id: order._id, orderNo: order.orderId, total: total ?? order.orderAmount, riderPhone: rider.phone })
  }

  return (
    <View style={[styles.row, { backgroundColor: c.saffronSoft }, style]}>
      <View style={[styles.avatar, { backgroundColor: c.saffron }]}>
        <Icon name='user' size={22} color={c.onSaffron} />
      </View>
      <View style={styles.name}>
        <DText variant='h3' numberOfLines={2}>{rider.name}</DText>
        <DText variant='caption' color='inkMuted'>{rating?.count > 0 ? `${t('dsRCourier')} · ★ ${rating.average.toFixed(1)} · ${rating.count}` : t('dsRCourier')}</DText>
      </View>
      <IconButton icon='chat' label={t('dsChatCourier')} badge={unread ? 1 : undefined} onPress={openChat} />
      <IconButton icon='phone' variant='blue' label={t('dsRCallCourier')} onPress={() => callNumber(rider.phone)} />
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', alignItems: 'center', gap: space[3], borderRadius: radius.md, padding: space[3] },
  avatar: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  // Below this width the buttons move to the next line
  name: { flexGrow: 1, flexShrink: 1, flexBasis: 120 }
})

export default CourierContact
