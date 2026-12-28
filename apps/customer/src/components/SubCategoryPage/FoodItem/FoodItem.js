import React from 'react'
import { useTranslation } from 'react-i18next'
import { ProductCard, StatusPill, stepperLabels } from '../../../ui/dastras'
import { calculateDiscountedPrice } from '../../../utils/calculateDiscountedPrice'
import { isSoldOut } from '../../../utils/availability'

const FoodItem = ({ item, quantity = 0, onPress }) => {
  const { t } = useTranslation()
  const variation = item.variations?.[0]
  const price = Number(variation?.price || 0)
  const discount = Number(variation?.discounted || 0)
  const isOutOfStock = isSoldOut(item)

  let badge = null
  if (isOutOfStock) badge = <StatusPill tone='neutral' label={t('dsOutOfStock')} />
  else if (quantity > 0) badge = <StatusPill tone='blue' label={String(quantity)} />

  return (
    <ProductCard
      layout='grid'
      icon='basket'
      title={item.title}
      price={price}
      oldPrice={discount > 0 ? calculateDiscountedPrice(price, discount) : null}
      image={item?.image && String(item.image).trim() !== '' ? item.image : null}
      badge={badge}
      addLabel={t('dsAdd')}
      stepperLabels={stepperLabels(t)}
      style={isOutOfStock ? { opacity: 0.5 } : null}
      onPress={onPress}
      onAdd={isOutOfStock ? undefined : onPress}
    />
  )
}

export default FoodItem
