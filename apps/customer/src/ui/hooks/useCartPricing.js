import { useContext, useMemo } from 'react'
import UserContext from '../../context/User'
import { calculateOrderPricing } from '../../utils/orderPricing'
import { populateCart } from '../../utils/populateCart'
import useDeliveryPrice from './useDeliveryPrice'
import useRestaurant from './useRestaurant'

// The one calculation of the current cart, for the cart and the checkout.
export default function useCartPricing({ tip = 0 } = {}) {
  const { cart, restaurant: restaurantId, coupon, isPickup } = useContext(UserContext)
  const { data } = useRestaurant(restaurantId)
  const restaurant = data?.restaurant
  const { delivery, quote } = useDeliveryPrice(restaurantId, restaurant, { pickup: isPickup })
  const pricing = useMemo(
    () => calculateOrderPricing({
      cart: populateCart(restaurant, cart),
      discountPercent: coupon?.discount,
      taxPercent: restaurant?.tax,
      delivery,
      tip: isPickup ? 0 : tip,
      minimumOrder: restaurant?.minimumOrder
    }),
    [restaurant, cart, coupon?.discount, delivery, isPickup, tip]
  )
  return { pricing, quote }
}
