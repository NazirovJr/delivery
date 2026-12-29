import React, { useContext, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { gql, useMutation } from '@apollo/client'
import { useTranslation } from 'react-i18next'
import { answerOrderChange } from '../../apollo/mutations'
import OrdersContext from '../../context/Orders'
import { FlashMessage } from '../../ui/FlashMessage/FlashMessage'
import errorText from '../../utils/errorText'
import CallUs from '../CallUs/CallUs'
import { Button, Card, DText, formatPrice, space, useDastras } from '../../ui/dastras'

const ANSWER_ORDER_CHANGE = gql`
  ${answerOrderChange}
`

const TITLES = { REPLACE: 'orderChangeReplace', REMOVE: 'orderChangeRemove', EXTRA_COST: 'orderChangeExtra' }

// A replacement or an extra cost the customer is asked to confirm; renders nothing otherwise.
const OrderChangeCard = ({ order }) => {
  const { t } = useTranslation()
  const { c } = useDastras()
  const { orders, reFetchOrders } = useContext(OrdersContext)
  const [answered, setAnswered] = useState(null)
  const [answer, { loading }] = useMutation(ANSWER_ORDER_CHANGE, {
    onError: (error) => {
      FlashMessage({ message: errorText(error, t) })
      reFetchOrders()
    }
  })
  // The list is the freshest copy: the screen's own merged one can keep an old value
  const current = orders?.find((o) => o?._id === order?._id) ?? order
  const change = current?.pendingChange
  if (!change || change._id === answered) return null

  const send = async(accept) => {
    const { data } = await answer({ variables: { id: change._id, accept } })
    if (!data) return
    setAnswered(change._id)
    reFetchOrders()
  }

  return (
    <Card style={[styles.card, { backgroundColor: c.saffronSoft }]}>
      <DText variant='h3'>{t(TITLES[change.kind] ?? 'orderChangeExtra')}</DText>
      {!!change.lineTitle && (
        <View>
          <DText variant='caption' color='inkMuted'>{t('orderChangeWas')}</DText>
          <DText variant='bodyStrong'>{`${change.lineTitle} · ${formatPrice(change.lineAmount)}`}</DText>
        </View>
      )}
      {change.kind !== 'REMOVE' && (
        <View>
          <DText variant='caption' color='inkMuted'>{t('orderChangeOffer')}</DText>
          <DText variant='bodyStrong'>{`${change.text} · ${change.kind === 'EXTRA_COST' ? '+' : ''}${formatPrice(change.amount)}`}</DText>
        </View>
      )}
      {change.newTotal != null && <DText variant='h3'>{t('orderChangeNewTotal', { total: formatPrice(change.newTotal) })}</DText>}
      <Button variant='primary' size='lg' block label={t('orderChangeYes')} disabled={loading} onPress={() => send(true)} />
      <Button variant='secondary' size='lg' block label={t('orderChangeNo')} disabled={loading} onPress={() => send(false)} />
      <CallUs order={current} quiet />
    </Card>
  )
}

const styles = StyleSheet.create({
  card: { marginHorizontal: space[4], marginVertical: space[3], gap: space[3] }
})

export default OrderChangeCard
