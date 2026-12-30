import { useContext, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { v1 as uuidv1 } from 'uuid'
import { logger } from '@dastras/core'
import UserContext from '../../context/User'
import { mergeCart } from '../../utils/reorder'
import askReplaceCart from '../../utils/askReplaceCart'

export default function useReorder(restaurantId, navigation) {
  const { t } = useTranslation()
  const { cart, restaurant: cartRestaurant, setCartRestaurant, updateCart, clearCart } = useContext(UserContext)
  const [adding, setAdding] = useState(false)
  // A ref, not state: a second tap arrives before the re-render.
  const busy = useRef(false)

  const release = () => {
    busy.current = false
    setAdding(false)
  }

  const save = async (lines, replace) => {
    try {
      if (replace) await clearCart()
      await setCartRestaurant(restaurantId)
      await updateCart(mergeCart(replace ? [] : cart, lines, uuidv1))
      navigation.reset({ routes: [{ name: 'Main' }, { name: 'Cart' }] })
    } catch (error) {
      logger.error('Reorder failed', error)
      release()
    }
  }

  const addToCart = (lines) => {
    if (busy.current) return
    busy.current = true
    setAdding(true)
    if (cart.length > 0 && cartRestaurant !== restaurantId) {
      askReplaceCart(t, () => save(lines, true), release)
    } else {
      save(lines, false)
    }
  }

  return { addToCart, adding }
}
