import React, { useContext, useMemo } from 'react'
import { StyleSheet, View } from 'react-native'
import { useNavigation } from '@react-navigation/native'
import { useTranslation } from 'react-i18next'
import OrdersContext from '../../../context/Orders'
import { isErrand } from '../../../utils/errand'
import { Button, Card, DText, SectionHead, space } from '../../../ui/dastras'

const DELIVERED = ['DELIVERED', 'COMPLETED']
const LIMIT = 3

// The last delivered order of each merchant; the Reorder screen checks what can be ordered now.
function OrderAgain() {
  const { t } = useTranslation()
  const navigation = useNavigation()
  const { pastOrders = [] } = useContext(OrdersContext)

  const orders = useMemo(() => {
    const byMerchant = new Map()
    for (const order of pastOrders) {
      const id = order?.restaurant?._id
      if (id && !byMerchant.has(id) && DELIVERED.includes(order.orderStatus) && !isErrand(order) && order.items?.length) {
        byMerchant.set(id, order)
      }
    }
    return [...byMerchant.values()].slice(0, LIMIT)
  }, [pastOrders])

  if (!orders.length) return null

  return (
    <View style={ds.section}>
      <SectionHead title={t('Order it again')} />
      {orders.map((item) => {
        const open = () => navigation.navigate('Reorder', { item })
        return (
          <Card key={item._id} onPress={open} style={ds.card}>
            <DText variant='bodyStrong' numberOfLines={2}>{item.restaurant.name}</DText>
            <DText variant='caption' color='inkMuted' numberOfLines={2}>{item.items.map(({ quantity, title }) => `${quantity}× ${title}`).join(', ')}</DText>
            <Button variant='secondary' size='sm' label={t('dsRRepeat')} onPress={open} />
          </Card>
        )
      })}
    </View>
  )
}

const ds = StyleSheet.create({
  section: { paddingHorizontal: space[4], marginTop: space[4], gap: space[3] },
  card: { gap: space[2] }
})

export default React.memo(OrderAgain)
