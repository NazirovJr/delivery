import React, { useContext, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { logger } from '@dastras/core'
import UserContext from '../../context/User'
import { ProductCard, StatusPill, stepperLabels } from '../../ui/dastras'
import askReplaceCart from '../../utils/askReplaceCart'
import { isSoldOut } from '../../utils/availability'
import { isOpen } from '../../utils/customFunctions'
import { dishQuantity, isSimpleDish } from '../../utils/menu'

// The one card of a dish or product. `onOpen` shows the dish screen: options, or why it cannot be ordered.
function DishCard({ food, restaurant, onOpen, meta, style }) {
  const { t } = useTranslation()
  const { cart, restaurant: cartRestaurant, setCartRestaurant, clearCart, addCartItem, addQuantity, removeQuantity } = useContext(UserContext)
  const busy = useRef(false)

  const soldOut = isSoldOut(food)
  const simple = isSimpleDish(food)
  const variation = food?.variations?.find((item) => !item.isOutOfStock) ?? food?.variations?.[0]
  const lines = cart.filter((line) => line._id === food?._id)
  const quantity = dishQuantity(cart, food?._id)

  // A second tap before the cart is saved would add a second line
  const once = async(change) => {
    if (busy.current) return
    busy.current = true
    try {
      await change()
    } catch (error) {
      logger.error('Cart was not changed', error)
    } finally {
      busy.current = false
    }
  }

  const add = async(replace) => {
    if (replace) await clearCart()
    await setCartRestaurant(restaurant._id)
    if (!replace && lines.length) await addQuantity(lines[0].key)
    else await addCartItem(food._id, variation._id, 1, [], replace || !cartRestaurant)
  }

  const onAdd = () => {
    if (!simple || soldOut || !isOpen(restaurant)) return onOpen()
    if (cartRestaurant && cartRestaurant !== restaurant._id) return askReplaceCart(t, () => once(() => add(true)))
    return once(() => add(false))
  }

  const onQuantityChange = (next) => (next > quantity ? onAdd() : once(() => removeQuantity(lines[lines.length - 1].key)))

  let badge = null
  if (soldOut) badge = <StatusPill tone='neutral' label={t('dsOutOfStock')} />
  else if (!simple && quantity > 0) badge = <StatusPill tone='blue' label={String(quantity)} />

  return (
    <ProductCard
      layout='row'
      icon={restaurant?.shopType === 'grocery' ? 'basket' : 'bowl'}
      title={food?.title}
      meta={meta ?? (food?.description?.trim() || undefined)}
      price={Number(variation?.price ?? 0)}
      oldPrice={variation?.discounted > 0 ? Number(variation.price) + Number(variation.discounted) : null}
      image={food?.image?.trim() ? food.image : null}
      badge={badge}
      quantity={simple ? quantity : 0}
      onQuantityChange={onQuantityChange}
      addLabel={t('dsAdd')}
      stepperLabels={stepperLabels(t)}
      onPress={onOpen}
      onAdd={soldOut ? undefined : onAdd}
      style={[soldOut ? { opacity: 0.5 } : null, style]}
    />
  )
}

export default DishCard
