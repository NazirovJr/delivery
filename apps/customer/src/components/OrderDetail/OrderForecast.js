import React from 'react'
import { StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { orderTimeLine } from '../../utils/orderTime'
import { statusHint, statusTitle } from '../../utils/orderStatusText'
import CallUs from '../CallUs/CallUs'
import { DText, space } from '../../ui/dastras'

// Top of the order sheet: what is happening and when it comes.
const OrderForecast = ({ order, status, eta, now, callNote }) => {
  const { t } = useTranslation()
  const time = orderTimeLine(order, t, { now, eta })
  const hint = statusHint(status, t)

  return (
    <View style={styles.box}>
      <DText variant='h2'>{statusTitle(status, t)}</DText>
      {!!hint && <DText variant='caption' color='inkMuted'>{hint}</DText>}
      {!!time && <DText variant='h3' color={time.late ? 'danger' : 'ink'}>{time.text}</DText>}
      {!!time?.late && <CallUs order={order} note={callNote} style={styles.call} />}
    </View>
  )
}

const styles = StyleSheet.create({
  box: { gap: space[1] },
  call: { marginTop: space[3] }
})

export default OrderForecast
