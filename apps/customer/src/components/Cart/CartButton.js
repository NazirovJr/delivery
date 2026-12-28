import React from 'react'
import { useNavigation } from '@react-navigation/native'
import { useTranslation } from 'react-i18next'
import useCartSummary from '../../ui/hooks/useCartSummary'
import { CartBar, formatPrice } from '../../ui/dastras'
import { itemsKey } from '../../utils/orderPricing'

// «Корзина · 2 товара · 70 сомонӣ»; below it the missing amount to the minimum, else eta.
function CartButton({ eta }) {
  const { t, i18n } = useTranslation()
  const navigation = useNavigation()
  const { count, total, missing } = useCartSummary()
  return (
    <CartBar
      count={count}
      total={total}
      label={`${t('dsCart')} · ${t(itemsKey(count, i18n.language), { count })}`}
      eta={missing > 0 ? t('dsMinOrderMissing', { amount: formatPrice(missing) }) : eta}
      onPress={() => navigation.navigate('Cart')}
    />
  )
}

export default CartButton
