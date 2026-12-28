import { useContext, useMemo } from 'react'
import UserContext from '../../context/User'
import { calculateOrderPricing } from '../../utils/orderPricing'
import { populateCart } from '../../utils/populateCart'
import useRestaurant from './useRestaurant'

// Item count, goods sum and the amount missing to the minimum order of the current cart.
export default function useCartSummary() {
  const { cart, cartCount, restaurant } = useContext(UserContext)
  const { data } = useRestaurant(cartCount > 0 ? restaurant : null)
  const { goods, missing } = useMemo(
    () => calculateOrderPricing({ cart: populateCart(data?.restaurant, cart), minimumOrder: data?.restaurant?.minimumOrder }),
    [data?.restaurant, cart]
  )
  return { count: cartCount, total: goods, missing, restaurantName: data?.restaurant?.name }
}
