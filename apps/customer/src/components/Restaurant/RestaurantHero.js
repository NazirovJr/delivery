import React, { memo, useMemo } from 'react'
import { Linking, Pressable, StyleSheet, View } from 'react-native'
import Animated, { Extrapolation, interpolate, useAnimatedStyle } from 'react-native-reanimated'
import { useNavigation } from '@react-navigation/native'
import { useTranslation } from 'react-i18next'
import { businessClock } from '@dastras/core'
import { scale } from '../../utils/scaling'
import FavoriteButton from '../FavButton/FavouriteButton'
import ShimmerImage from '../ShimmerImage/ShimmerImage'
import DeliveryTerms from '../Cart/DeliveryTerms'
import { closedText } from '../../utils/availability'
import { resolveRestaurantImage } from '../../utils/resolveImageUrl'
import { storeCall } from '../../utils/storeCall'
import { Button, DText, StatusPill, formatRating, radius, space, useDastras } from '../../ui/dastras'

const HERO_TRANSLATE_DISTANCE = scale(18)

function RestaurantHero({ aboutObject, displayedDeliveryMinutes, scrollY, fadeDistance }) {
  const navigation = useNavigation()
  const { t } = useTranslation()
  const { c } = useDastras()

  const currentDayShort = useMemo(() => businessClock().day, [])
  const todayOpeningTimes = aboutObject?.openingTimes?.find((opening) => opening.day === currentDayShort)
  const heroImageUrl = useMemo(() => resolveRestaurantImage(aboutObject) || null, [aboutObject])

  const heroAnimatedStyle = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.value, [0, fadeDistance * 0.6, fadeDistance], [1, 0.45, 0], Extrapolation.CLAMP),
    transform: [
      {
        translateY: interpolate(scrollY.value, [0, fadeDistance], [0, -HERO_TRANSLATE_DISTANCE], Extrapolation.CLAMP)
      }
    ]
  }))

  const openReviews = () => {
    navigation.navigate('Reviews', {
      restaurantObject: { ...aboutObject, isOpen: null },
      tab: false
    })
  }

  const hours = todayOpeningTimes?.times?.length
    ? todayOpeningTimes.times.map((tm) => `${tm.startTime[0]}:${tm.startTime[1]} - ${tm.endTime[0]}:${tm.endTime[1]}`).join(', ')
    : null
  const hasReviews = aboutObject?.total > 0
  const call = storeCall({ restaurant: aboutObject })

  return (
    <Animated.View style={[{ backgroundColor: c.surface }, heroAnimatedStyle]}>
      <ShimmerImage imageUrl={heroImageUrl} style={styles.heroImage} resizeMode='cover' fallbackIcon={aboutObject?.shopType === 'grocery' ? 'basket' : 'bowl'} fallbackIconSize={48} />

      <View style={[styles.sheet, { backgroundColor: c.surface }]}>
        <View style={styles.titleRow}>
          <DText variant='h1' style={styles.title} numberOfLines={2}>{aboutObject?.restaurantName}</DText>
          <FavoriteButton restaurantId={aboutObject?.restaurantId} />
        </View>

        {!!aboutObject?.restaurantCuisines?.length && (
          <DText variant='bodyLg' color='inkMuted'>{aboutObject.restaurantCuisines.join(', ')}</DText>
        )}

        <View style={styles.pills}>
          <Pressable accessibilityRole='button' disabled={!hasReviews} onPress={openReviews} hitSlop={8}>
            <StatusPill icon='star' label={hasReviews ? `${formatRating(aboutObject.average)} · ${aboutObject.total}` : t('dsNoReviews')} />
          </Pressable>
          <StatusPill icon='clock' label={`${displayedDeliveryMinutes} ${t('dsMin')}`} />
          {aboutObject?.IsOpen
            ? <StatusPill tone='blue' icon='check' label={t('Open')} />
            : <StatusPill tone='danger' icon='close' label={closedText(aboutObject, t)} />}
        </View>

        <DeliveryTerms restaurantId={aboutObject?.restaurantId} />

        {!!todayOpeningTimes && <DText variant='caption' color='inkMuted'>{t('dsToday')}: {hours ?? t('ClosedAllDay')}</DText>}

        {!!call && (
          <Button variant='ghost' label={t(call.labelKey)} onPress={() => Linking.openURL(`tel:${call.phone}`).catch(() => {})} />
        )}

        <View style={styles.links}>
          {hasReviews && <Button variant='ghost' size='sm' label={t('seeReviews')} onPress={openReviews} />}
          <Button
            variant='ghost'
            size='sm'
            label={t('dsAbout')}
            onPress={() => navigation.navigate('About', { restaurantObject: { ...aboutObject }, tab: false })}
          />
        </View>
      </View>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  heroImage: { width: '100%', height: scale(240) },
  sheet: {
    marginTop: -radius.xl,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingTop: space[6],
    paddingHorizontal: space[4],
    paddingBottom: space[3],
    gap: space[2]
  },
  titleRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[2] },
  title: { flex: 1 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2], alignItems: 'center' },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2], marginLeft: -space[3] }
})

export default memo(RestaurantHero)
