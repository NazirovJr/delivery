import React, { useState, useEffect, useLayoutEffect, useMemo } from 'react'
import { View, ScrollView, StatusBar, Platform, StyleSheet } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useFocusEffect } from '@react-navigation/native'
import Analytics from '../../utils/analytics'
import navigationService from '../../routes/navigationService'
import { useTranslation } from 'react-i18next'
import { useRestaurant } from '../../ui/hooks'
import ErrorView from '../../components/ErrorView/ErrorView'
import ReorderItem from '../../components/ReorderItem/ReorderItem'
import { checkOrder } from '../../utils/reorder'
import { isOpen } from '../../utils/customFunctions'
import { closedText } from '../../utils/availability'
import { AppBar, Button, DText, Spinner, space, useDastras } from '../../ui/dastras'
import useReorder from './useReorder'
import { FieldError } from '../../components/Checkout/FieldError'

// Today's name, photo and price of a line that can be ordered now.
function describe(line, restaurant) {
  const food = restaurant.categories.flatMap((category) => category.foods).find(({ _id }) => _id === line._id)
  const variation = food.variations.find(({ _id }) => _id === line.variation._id)
  const options = line.addons.flatMap((addon) => addon.options.map(({ _id }) => restaurant.options.find((option) => option._id === _id)))
  return {
    dealName: variation.title ? `${food.title} (${variation.title})` : food.title,
    optionsTitle: options.map(({ title }) => title),
    itemImage: food.image,
    dealPrice: options.reduce((sum, { price }) => sum + price, variation.price) * line.quantity
  }
}

function Reorder({ navigation, route }) {
  const analytics = Analytics()
  const { t } = useTranslation()
  const { c, scheme } = useDastras()
  const order = route.params.item
  const { data, loading, error, refetch } = useRestaurant(order.restaurant._id)
  const { addToCart, adding } = useReorder(order.restaurant._id, navigation)
  // Everything available goes in; the customer only takes away what is not needed
  const [excluded, setExcluded] = useState([])
  const [emptyTried, setEmptyTried] = useState(false)

  useFocusEffect(() => {
    if (Platform.OS === 'android') {
      StatusBar.setBackgroundColor(c.surface)
    }
    StatusBar.setBarStyle(scheme === 'dark' ? 'light-content' : 'dark-content')
  })

  useLayoutEffect(() => {
    navigation.setOptions({ headerShown: false })
  }, [navigation])
  useEffect(() => {
    analytics.track(analytics.events.NAVIGATE_TO_REORDER)
  }, [])

  const restaurant = data?.restaurant
  const checked = useMemo(() => (restaurant ? checkOrder(order.items, restaurant) : []), [order.items, restaurant])
  const available = checked.some(({ line }) => line)
  const selected = checked.filter(({ line }, index) => line && !excluded.includes(index)).map(({ line }) => line)
  const toggle = (index) => setExcluded((current) => (current.includes(index) ? current.filter((i) => i !== index) : [...current, index]))
  const closed = restaurant && !isOpen(restaurant)
  const notice = !restaurant ? t('reorderStoreGone') : closed ? closedText(restaurant, t) : available ? null : t('reorderNothing')

  const renderBody = () => {
    if (!restaurant && loading) return <View style={ds.center}><Spinner /></View>
    if (!restaurant && error) return <ErrorView refetchFunctions={[refetch]} />
    return (
      <>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={ds.body}>
          <DText variant='h3'>{notice || t('ItemsOrderAgain')}</DText>
          {checked.map(({ item, line }, index) => (
            <ReorderItem
              key={index}
              quantity={item.quantity}
              {...(line ? describe(line, restaurant) : { dealName: item.title, unavailable: true })}
              checked={!excluded.includes(index)}
              onPress={() => toggle(index)}
            />
          ))}
        </ScrollView>
        {!!restaurant && (
          <View style={ds.footer}>
            <FieldError message={emptyTried && !selected.length && !closed && available ? t('dsReorderPick') : ''} />
            {closed || !available
              ? <Button variant='primary' size='lg' block label={t('See Menu')} onPress={() => navigation.navigate('Restaurant', { _id: restaurant._id })} />
              : <Button variant='primary' size='lg' block label={t('addToCart')} loading={adding} disabled={adding} onPress={() => (selected.length ? addToCart(selected) : setEmptyTried(true))} />}
          </View>
        )}
      </>
    )
  }

  return (
    <SafeAreaView edges={['top', 'bottom', 'left', 'right']} style={{ flex: 1, backgroundColor: c.surface }}>
      <AppBar title={t('titleReorder')} onBack={() => navigationService.goBack()} backLabel={t('dsBack')} />
      {renderBody()}
    </SafeAreaView>
  )
}

const ds = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  body: { padding: space[4], paddingTop: space[2], gap: space[3] },
  footer: { padding: space[4] }
})

export default Reorder
