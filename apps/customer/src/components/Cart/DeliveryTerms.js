import React from 'react'
import { StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import useDeliveryPrice from '../../ui/hooks/useDeliveryPrice'
import useRestaurant from '../../ui/hooks/useRestaurant'
import { StatusPill, formatPrice, space } from '../../ui/dastras'

// Minimum order and delivery price at the top of a merchant screen, only what is known.
function DeliveryTerms({ restaurantId }) {
  const { t } = useTranslation()
  const { data } = useRestaurant(restaurantId)
  const restaurant = data?.restaurant
  const { delivery } = useDeliveryPrice(restaurantId, restaurant)
  const { state, base, freeFrom } = delivery
  const minimum = Number(restaurant?.minimumOrder) || 0
  const priced = state === 'exact' || state === 'approximate'
  return (
    <View style={styles.pills}>
      {minimum > 0 && <StatusPill icon='bag' label={`${t('dsMinOrder')} ${formatPrice(minimum)}`} />}
      {priced && (
        <StatusPill
          icon='scooter'
          label={t(state === 'exact' ? 'dsDeliveryPrice' : 'dsDeliveryApprox', { amount: base > 0 ? formatPrice(base) : t('dsFree') })}
        />
      )}
      {priced && base > 0 && freeFrom > 0 && <StatusPill icon='scooter' label={t('dsFreeDeliveryFrom', { amount: formatPrice(freeFrom) })} />}
      {!!restaurant?.ownDelivery && <StatusPill icon='scooter' label={t('dsOwnDelivery')} />}
    </View>
  )
}

const styles = StyleSheet.create({
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2], alignItems: 'center' }
})

export default React.memo(DeliveryTerms)
