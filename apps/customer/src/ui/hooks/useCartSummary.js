import { useContext, useMemo } from 'react'
import UserContext from '../../context/User'
import { populateCart } from '../../utils/populateCart'
import useRestaurant from './useRestaurant'

// Item count and total of the current cart, priced from the cart restaurant's menu.
export default function useCartSummary() {
  const { cart, cartCount, restaurant } = useContext(UserContext)
  const { data } = useRestaurant(cartCount > 0 ? restaurant : null)
  const total = useMemo(
    () => populateCart(data?.restaurant, cart).reduce((sum, item) => sum + Number(item.price) * item.quantity, 0),
    [data?.restaurant, cart]
  )
  return { count: cartCount, total, restaurantName: data?.restaurant?.name }
}
