import { useRef } from 'react'
import { useApolloClient } from '@apollo/client'
import { useNavigation } from '@react-navigation/native'
import { logger } from '@dastras/core'
import { RESTAURANT } from '../../ui/hooks/useRestaurant'
import { isOpen } from '../../utils/customFunctions'

// Opens the dish's cafe and, if the dish can be ordered now, the dish on top of it
export default function useOpenDish() {
  const client = useApolloClient()
  const navigation = useNavigation()
  const busy = useRef(false)

  return async({ food, restaurant }) => {
    if (busy.current) return
    busy.current = true
    const open = isOpen(restaurant)
    let menu = null
    if (open && !food.isOutOfStock) {
      try {
        const { data } = await client.query({ query: RESTAURANT, variables: { id: restaurant._id }, fetchPolicy: 'network-only' })
        menu = data?.restaurant
      } catch (error) {
        logger.warn('Menu for a found dish did not load', error)
      }
    }
    busy.current = false
    if (!navigation.isFocused()) return

    const screen = restaurant.shopType === 'grocery' ? 'NewRestaurantDetailDesign' : 'Restaurant'
    navigation.navigate(screen, { ...restaurant, isOpen: open })

    const dish = menu?.categories?.flatMap((category) => category.foods ?? []).find((item) => item._id === food._id)
    if (!dish || dish.isOutOfStock) return
    navigation.navigate('ItemDetail', {
      food: { ...dish, restaurant: restaurant._id, restaurantName: restaurant.name },
      addons: menu.addons || [],
      options: menu.options || [],
      restaurant: restaurant._id
    })
  }
}
