import React from 'react'
import { View, useWindowDimensions } from 'react-native'
import { useTranslation } from 'react-i18next'
import { useNavigation } from '@react-navigation/native'
import styles from './styles'
import { SectionHead, space } from '../../../ui/dastras'
import NewRestaurantCard from '../RestaurantCard/NewRestaurantCard'
import { isOpen } from '../../../utils/customFunctions'

// A titled two-column grid of merchants; «Все» opens the full list.
function MainRestaurantCard({ title, orders, menuParams }) {
  const { t } = useTranslation()
  const navigation = useNavigation()
  const { width } = useWindowDimensions()
  const cardWidth = Math.floor((width - space[4] * 2 - space[3]) / 2)

  if (!orders?.length) return null

  return (
    <View style={styles().orderAgainSec}>
      <SectionHead
        title={t(title)}
        style={{ paddingHorizontal: space[4] }}
        action={t('dsAll')}
        onAction={() => navigation.navigate('Menu', menuParams)}
      />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space[3], paddingHorizontal: space[4] }}>
        {orders.map((item) => (
          <NewRestaurantCard key={item._id} {...item} cardWidth={cardWidth} isOpen={isOpen(item)} />
        ))}
      </View>
    </View>
  )
}

export default React.memo(MainRestaurantCard)
