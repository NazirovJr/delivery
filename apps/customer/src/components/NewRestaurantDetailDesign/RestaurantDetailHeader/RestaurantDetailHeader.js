import React, { useCallback, useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { businessClock } from '@dastras/core'
import ShimmerImage from '../../ShimmerImage/ShimmerImage'
import FavoriteButton from '../../FavButton/FavouriteButton'
import { Button, DText, IconButton, StatusPill, formatPrice, formatRating, radius, space, useDastras } from '../../../ui/dastras'
import { resolveRestaurantImage } from '../../../utils/resolveImageUrl'
import { scale } from '../../../utils/scaling'

export const HERO_HEIGHT = scale(200)

function RestaurantDetailHeader({ restaurant, configuration, t, navigation, onOpenSearch }) {
  const { c } = useDastras()
  const insets = useSafeAreaInsets()
  const [expanded, setExpanded] = useState(false)

  const currentDayShort = businessClock().day
  const todayOpeningTimes = restaurant?.openingTimes?.find((opening) => opening.day === currentDayShort)

  const openReviews = useCallback(() => {
    navigation.navigate('Reviews', { restaurantObject: { ...restaurant } })
  }, [navigation, restaurant])

  const openAbout = useCallback(() => {
    navigation.navigate('About', { restaurantObject: { ...restaurant } })
  }, [navigation, restaurant])

  const isOpen = restaurant?.isOpen ?? restaurant?.isAvailable
  const cuisineText = restaurant?.cuisines?.join(', ') ?? ''
  const hasReviews = restaurant?.reviewData?.total > 0
  const hours = todayOpeningTimes?.times?.length
    ? todayOpeningTimes.times.map((tm) => `${tm.startTime[0]}:${tm.startTime[1]} - ${tm.endTime[0]}:${tm.endTime[1]}`).join(', ')
    : null

  return (
    <View style={{ backgroundColor: c.surface }}>
      <ShimmerImage
        imageUrl={resolveRestaurantImage(restaurant) || null}
        style={styles.hero}
        resizeMode='cover'
        fallbackIcon='basket'
        fallbackIconSize={48}
      />
      <View style={[styles.topRow, { top: insets.top + space[2] }]}>
        <IconButton icon='chevron-left' label={t('dsBack')} variant='glass' onPress={() => navigation.goBack()} />
        <IconButton icon='search' label={t('dsSearch')} variant='glass' onPress={onOpenSearch} />
      </View>

      <View style={[styles.sheet, { backgroundColor: c.surface }]}>
        <View style={styles.titleRow}>
          <DText variant='h1' style={styles.flex} numberOfLines={2}>{restaurant?.name}</DText>
          <FavoriteButton restaurantId={restaurant?._id} />
        </View>

        {!!cuisineText && (
          <Pressable
            disabled={cuisineText.length <= 40}
            onPress={() => setExpanded((prev) => !prev)}
            accessibilityRole='button'
          >
            <DText variant='bodyLg' color='inkMuted' numberOfLines={expanded ? undefined : 1}>{cuisineText}</DText>
          </Pressable>
        )}

        <View style={styles.pills}>
          <Pressable accessibilityRole='button' disabled={!hasReviews} onPress={openReviews} hitSlop={8}>
            <StatusPill
              icon='star'
              label={hasReviews ? `${formatRating(restaurant.reviewData.ratings)} · ${restaurant.reviewData.total}` : t('dsNoReviews')}
            />
          </Pressable>
          <StatusPill icon='clock' label={`${restaurant?.deliveryTime ?? '...'} ${t('dsMin')}`} />
          {isOpen
            ? <StatusPill tone='blue' icon='check' label={t('Open')} />
            : <StatusPill tone='danger' icon='close' label={t('Closed')} />}
        </View>

        <View style={styles.pills}>
          <StatusPill icon='scooter' label={`${t('dsDeliveryShort')} ${formatPrice(Number(configuration?.deliveryRate ?? 0))}`} />
          {!!restaurant?.ownDelivery && <StatusPill icon='scooter' label={t('dsOwnDelivery')} />}
          {restaurant?.minimumOrder > 0 && (
            <StatusPill icon='bag' label={`${t('dsMinOrder')} ${formatPrice(Number(restaurant.minimumOrder))}`} />
          )}
        </View>

        {todayOpeningTimes && (
          <DText variant='caption' color='inkMuted'>
            {t('dsToday')}: {hours ?? t('ClosedAllDay')}
          </DText>
        )}

        <View style={styles.links}>
          {hasReviews && <Button variant='ghost' size='sm' label={t('seeReviews')} onPress={openReviews} />}
          <Button variant='ghost' size='sm' label={t('dsAbout')} onPress={openAbout} />
        </View>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  hero: { width: '100%', height: HERO_HEIGHT },
  topRow: { position: 'absolute', left: space[4], right: space[4], flexDirection: 'row', justifyContent: 'space-between' },
  sheet: {
    marginTop: -radius.xl,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingTop: space[6],
    paddingHorizontal: space[4],
    paddingBottom: space[3],
    gap: space[2]
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[2] },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2], alignItems: 'center' },
  links: { flexDirection: 'row', gap: space[2], marginLeft: -space[3] }
})

export default React.memo(RestaurantDetailHeader)
