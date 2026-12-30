import { View, FlatList } from 'react-native'
import React from 'react'
import { scale } from '../../utils/scaling'
import { food, relatedItems as relatedItemsQuery, restaurant as restaurantQuery } from '../../apollo/queries'
import { gql, useApolloClient, useQuery } from '@apollo/client'
import { useNavigation } from '@react-navigation/native'
import { useTranslation } from 'react-i18next'
import { DText, ProductCard, space, stepperLabels } from '../../ui/dastras'
import { IMAGE_LINK } from '../../utils/constants'
import { isSoldOut } from '../../utils/availability'

const RELATED_ITEMS = gql`${relatedItemsQuery}`
const RESTAURANT = gql`${restaurantQuery}`
const FOOD = gql`${food}`

const Section = ({ itemId, restaurantId, title, excludeIds = [] }) => {
  const { t } = useTranslation()
  const navigation = useNavigation()
  const client = useApolloClient()
  const { loading, error, data } = useQuery(RELATED_ITEMS, { variables: { itemId, restaurantId } })
  if (loading) return <View />
  if (error) return <View />
  const relatedItems = (data?.relatedItems ?? []).filter((id) => !excludeIds.includes(id))
    .map((id) => client.readFragment({ id: `Food:${id}`, fragment: FOOD }))
    .filter((item) => item && !isSoldOut(item))
  if (relatedItems.length < 1) return <View />
  const result = client.readQuery({ query: RESTAURANT, variables: { id: restaurantId } })
  const slicedItems = relatedItems.length > 3 ? relatedItems.slice(0, 3) : relatedItems
  const restaurant = result?.restaurant
  const renderItem = ({ item: food }) => {
    const imageUrl = food?.image && food?.image.trim() !== '' ? food?.image : IMAGE_LINK

    const onAdd = () => {
      navigation.push('ItemDetail', {
        food: {
          ...food,
          restaurantName: restaurant.name
        },
        addons: restaurant.addons,
        options: restaurant.options,
        restaurant: restaurant._id
      })
    }
    return (
      <ProductCard
        layout='grid'
        style={{ width: scale(168) }}
        title={food.title}
        price={Number(food.variations[0].price)}
        image={imageUrl === IMAGE_LINK ? null : imageUrl}
        addLabel={t('dsAdd')}
        stepperLabels={stepperLabels(t)}
        onPress={onAdd}
        onAdd={onAdd}
      />
    )
  }

  return (
    <View style={{ gap: space[3] }}>
      <DText variant='h3'>{title ?? t('addMore')}</DText>
      <FlatList
        data={slicedItems}
        renderItem={renderItem}
        keyExtractor={(item, index) => index.toString()}
        contentContainerStyle={{ gap: space[3] }}
        showsHorizontalScrollIndicator={false}
        horizontal
      />
    </View>
  )
}
export default Section
