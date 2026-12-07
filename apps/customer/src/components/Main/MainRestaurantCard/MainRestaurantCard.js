import React, { useCallback, useMemo } from 'react'
import { View, useWindowDimensions } from 'react-native'
import styles from './styles'
import useMultivendorTheme from '../../../ui/designSystem/useMultivendorTheme'
import { SkeletonBlock } from '../../../ui/designSystem'
import { SectionHead, space } from '../../../ui/dastras'
import { useTranslation } from 'react-i18next'
import NewRestaurantCard from '../RestaurantCard/NewRestaurantCard'
import MainLoadingUI from '../LoadingUI/MainLoadingUI'
import { useNavigation } from '@react-navigation/native'
import { isOpen } from '../../../utils/customFunctions'
import HorizontalFlashList from '../../Lists/HorizontalFlashList'
import { scale } from '../../../utils/scaling'
import { RESTAURANT_CARD_WIDTH } from '../RestaurantCard/styles'

// Card width + its trailing margin: lets the rail skip per-item measurement.
const RESTAURANT_ITEM_INTERVAL = RESTAURANT_CARD_WIDTH + space[3]
const getRestaurantItemLayout = (_, index) => ({
  length: RESTAURANT_ITEM_INTERVAL,
  offset: RESTAURANT_ITEM_INTERVAL * index,
  index
})
const keyExtractor = (item) => item._id

function PopularSectionSkeleton({ title, t }) {
  return (
    <View style={styles().orderAgainSec}>
      <SectionHead title={t(title)} style={{ paddingHorizontal: space[4] }} />
      <View style={{ flexDirection: 'row', gap: space[3], paddingHorizontal: space[4] }}>
        {[0, 1].map((item) => (
          <View key={`popular-skeleton-${item}`} style={{ flex: 1, gap: scale(9) }}>
            <SkeletonBlock height={scale(130)} borderRadius={scale(12)} />
            <SkeletonBlock width='62%' height={scale(16)} borderRadius={scale(6)} />
            <SkeletonBlock width='84%' height={scale(12)} borderRadius={scale(6)} />
          </View>
        ))}
      </View>
    </View>
  )
}

function MainRestaurantCard(props) {
  const { t, i18n } = useTranslation()
  const navigation = useNavigation()
  const { tokens } = useMultivendorTheme()
  const { width } = useWindowDimensions()
  const isRTL = i18n.dir() === 'rtl'
  const isGrid = props?.layout === 'grid'
  const gridCardWidth = Math.floor((width - space[4] * 2 - space[3]) / 2)

  const orders = useMemo(() => props?.orders || [], [props?.orders])

  const renderRestaurantItem = useCallback(({ item }) => {
    const restaurantOpen = isOpen(item)
    return <NewRestaurantCard {...item} isOpen={restaurantOpen} />
  }, [])

  if (props?.loading) {
    if (props?.queryType === 'topPicks') {
      return <PopularSectionSkeleton title={props?.title} t={t} />
    }

    return <MainLoadingUI />
  }
  // A failed/empty section should simply not render — never surface a raw
  // error string on the discovery page. Hide the whole section instead.
  if (props?.error || orders?.length <= 0) return <></>
  return (
    <View style={styles().orderAgainSec}>
      <SectionHead
        title={t(props?.title)}
        style={{ paddingHorizontal: space[4] }}
        action={t('dsAll')}
        onAction={() => {
          navigation.navigate('Menu', {
            selectedType: props?.selectedType ?? 'restaurant',
            queryType: props?.queryType ?? 'restaurant',
            shopType: props?.shopType ?? 'restaurant'
          })
        }}
      />
      {isGrid ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space[3], paddingHorizontal: space[4] }}>
          {orders.map((item) => (
            <NewRestaurantCard key={item._id} {...item} cardWidth={gridCardWidth} isOpen={isOpen(item)} />
          ))}
        </View>
      ) : (
        <HorizontalFlashList
          estimatedItemSize={224}
          contentContainerStyle={{
            flexGrow: 1,
            paddingStart: tokens.spacing.md,
            paddingEnd: tokens.spacing.sm,
            alignItems: 'flex-start'
          }}
          data={orders}
          keyExtractor={keyExtractor}
          getItemLayout={getRestaurantItemLayout}
          initialNumToRender={3}
          renderItem={renderRestaurantItem}
          inverted={isRTL}
        />
      )}
    </View>
  )
}

export default React.memo(MainRestaurantCard)
