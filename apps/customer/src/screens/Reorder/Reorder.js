import React, { useContext, useState, useEffect, useLayoutEffect } from 'react'
import { View, ScrollView, StatusBar, Platform, StyleSheet } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useFocusEffect } from '@react-navigation/native'
import UserContext from '../../context/User'
import Analytics from '../../utils/analytics'
import navigationService from '../../routes/navigationService'
import { useTranslation } from 'react-i18next'
import { useRestaurant } from '../../ui/hooks'
import ReorderItem from '../../components/ReorderItem/ReorderItem'
import { AppBar, Button, DText, space, useDastras } from '../../ui/dastras'

function Reorder(props) {
  const analytics = Analytics()

  const { t } = useTranslation()
  const { c, scheme } = useDastras()
  const order = props?.route.params.item
  const { setCartRestaurant, addCartItem } = useContext(UserContext)
  const { data } = useRestaurant(order.restaurant._id)

  useFocusEffect(() => {
    if (Platform.OS === 'android') {
      StatusBar.setBackgroundColor(c.surface)
    }
    StatusBar.setBarStyle(scheme === 'dark' ? 'light-content' : 'dark-content')
  })
  const [selectedItems, setItems] = useState([])

  useLayoutEffect(() => {
    props?.navigation.setOptions({ headerShown: false })
  }, [props?.navigation])
  useEffect(() => {
    async function Track() {
      await analytics.track(analytics.events.NAVIGATE_TO_REORDER)
    }
    Track()
  }, [])
  const onSelect = (index) => {
    if (selectedItems.includes(index)) {
      const filteredItems = selectedItems.filter((i) => i !== index)
      setItems(filteredItems)
    } else {
      setItems([...selectedItems, index])
    }
  }

  const onAddToCart = async () => {
    await setCartRestaurant(order.restaurant._id)
    selectedItems.forEach(async (index) => {
      const item = order.items[index]
      const addons = item.addons.map((addon) => ({
        _id: addon._id,
        options: addon.options.map(({ _id }) => ({
          _id
        }))
      }))
      await addCartItem(
        item.food,
        item.variation._id,
        item.quantity,
        addons,
        index === 0
      )
    })
    props?.navigation.reset({
      routes: [{ name: 'Main' }, { name: 'Cart' }]
    })
  }

  const restaurant = data?.restaurant
  const addons = restaurant?.addons
  const options = restaurant?.options
  const foods = restaurant?.categories?.map(c => c.foods.flat()).flat()

  function populateFood(cartItem) {
    const food = foods?.find(food => food._id === cartItem.food)
    if (!food) return null
    const variation = food.variations.find(
      variation => variation._id === cartItem.variation._id
    )
    if (!variation) return null

    const title = `${food.title}${variation.title ? `(${variation.title})` : ''
      }`
    let price = variation.price
    const optionsTitle = []
    if (cartItem.addons) {
      cartItem.addons.forEach(addon => {
        const cartAddon = addons.find(add => add._id === addon._id)
        if (!cartAddon) return null
        addon.options.forEach(option => {
          const cartOption = options.find(opt => opt._id === option._id)
          if (!cartOption) return null
          price += cartOption.price
          optionsTitle.push(cartOption.title)
        })
      })
    }
    const populateAddons = addons.filter((addon) =>
      food?.variations[0]?.addons?.includes(addon._id)
    )
    return {
      ...cartItem,
      optionsTitle,
      title: title,
      price: price.toFixed(2),
      image: food.image,
      addons: populateAddons
    }
  }

  return (
    <SafeAreaView edges={['top', 'bottom', 'left', 'right']} style={{ flex: 1, backgroundColor: c.surface }}>
      <AppBar title={t('titleReorder')} onBack={() => navigationService.goBack()} backLabel={t('dsBack')} />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={ds.body}>
        <DText variant='h3'>{t('ItemsOrderAgain')}</DText>
        {order.items.map((item, index) => {
          const food = populateFood(item)
          if (!food) {
            return null
          }
          return (
            <ReorderItem
              key={food?._id}
              quantity={food?.quantity}
              dealName={food?.title}
              optionsTitle={food?.optionsTitle}
              itemImage={food?.image}
              dealPrice={(
                parseFloat(food?.price) * food?.quantity
              ).toFixed(2)}
              checked={selectedItems.includes(index)}
              onPress={() => onSelect(index)}
            />
          )
        })}
      </ScrollView>
      <View style={ds.footer}>
        <Button variant='primary' size='lg' block label={t('addToCart')} disabled={selectedItems.length === 0} onPress={onAddToCart} />
      </View>
    </SafeAreaView>
  )
}

const ds = StyleSheet.create({
  body: { padding: space[4], paddingTop: space[2], gap: space[3] },
  footer: { padding: space[4] }
})

export default Reorder
