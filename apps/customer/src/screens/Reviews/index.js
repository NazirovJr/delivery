import React, { useLayoutEffect, useState } from 'react'
import { ScrollView, StatusBar, StyleSheet, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useTranslation } from 'react-i18next'
import ReviewCard from '../../components/Review/ReviewCard'
import { GET_REVIEWS_BY_RESTAURANT } from '../../apollo/queries'
import { useQuery, gql } from '@apollo/client'
import { AppBar, Card, Chip, ChipRow, DText, Icon, SectionHead, Spinner, StatusPill, radius, space, useDastras } from '../../ui/dastras'

import useNetworkStatus from '../../utils/useNetworkStatus'
import ErrorView from '../../components/ErrorView/ErrorView'

import {
  calculateDaysAgo,
  groupAndCount,
  sortReviews
} from '../../utils/customFunctions'

const Review = gql`
  ${GET_REVIEWS_BY_RESTAURANT}
`

const formatRating = (value) => String(Number(value || 0).toFixed(1)).replace('.', ',')

const Reviews = ({ navigation, route }) => {
  const { t } = useTranslation()
  const { c, scheme } = useDastras()

  const restaurant = route.params.restaurantObject
  const { restaurantId } = restaurant
  const {
    loading,
    error,
    refetch,
    data: reviewsdata
  } = useQuery(Review, {
    variables: { restaurant: restaurantId || restaurant?._id }
  })
  const rating = reviewsdata?.reviewsByRestaurant.ratings
  const total = reviewsdata?.reviewsByRestaurant.total
  const reviews = reviewsdata?.reviewsByRestaurant.reviews
  const reviewGroups = groupAndCount(
    reviewsdata?.reviewsByRestaurant.reviews,
    'rating'
  )
  const [sortBy, setSortBy] = useState('newest')
  const filterOptions = [
    { key: 'newest', label: t('Newest') },
    { key: 'highest', label: t('HighestRating') },
    { key: 'lowest', label: t('LowestRating') }
  ]
  useLayoutEffect(() => {
    navigation.setOptions({ headerShown: false })
  }, [navigation])
  const sorted = reviews && reviews?.length ? sortReviews([...reviews], sortBy) : []

  const calculatePercentages = (groups, total) => {
    if (!total || total <= 0) {
      return Object.keys(groups || {}).reduce((acc, key) => {
        acc[key] = 0
        return acc
      }, {})
    }

    // Calculate raw percentages
    const rawPercentages = {}
    let totalInteger = 0

    Object.keys(groups).forEach((key) => {
      const rawValue = (groups[key] / total) * 100
      // Store the raw value and its integer part
      rawPercentages[key] = {
        raw: rawValue,
        integer: Math.floor(rawValue),
        remainder: rawValue - Math.floor(rawValue)
      }
      totalInteger += Math.floor(rawValue)
    })

    // Determine how many points we need to distribute to reach 100%
    const remaining = 100 - totalInteger

    // Sort keys by remainder in descending order to allocate extra points
    const sortedKeys = Object.keys(rawPercentages).sort(
      (a, b) => rawPercentages[b].remainder - rawPercentages[a].remainder
    )

    // Distribute the remaining points to items with largest remainders
    for (let i = 0; i < remaining; i++) {
      if (i < sortedKeys.length) {
        rawPercentages[sortedKeys[i]].integer += 1
      }
    }

    // Create final percentage object
    const finalPercentages = {}
    Object.keys(rawPercentages).forEach((key) => {
      finalPercentages[key] = rawPercentages[key].integer
    })

    return finalPercentages
  }

  const percentages = calculatePercentages(reviewGroups, total)

  const { isConnected: connect } = useNetworkStatus()
  if (!connect) return <ErrorView refetchFunctions={[refetch]} />
  if (error) return <ErrorView refetchFunctions={[refetch]} />
  return (
    <SafeAreaView edges={['top', 'bottom', 'left', 'right']} style={{ flex: 1, backgroundColor: c.surface }}>
      <StatusBar backgroundColor={c.surface} barStyle={scheme === 'dark' ? 'light-content' : 'dark-content'} />
      <AppBar title={t('ratingAndreviews')} subtitle={restaurant.restaurantName} onBack={() => navigation.goBack()} backLabel={t('dsBack')} />
      {loading && <View style={ds.center}><Spinner /></View>}
      {!loading && (
        <ScrollView contentContainerStyle={ds.body} showsVerticalScrollIndicator={false}>
          <Card style={{ gap: space[3] }}>
            <View style={ds.summary}>
              <DText variant='h3'>{t('allRatings')} ({total ?? 0})</DText>
              <StatusPill icon='star' label={formatRating(rating)} />
            </View>
            {Object.keys(reviewGroups)
              .sort((a, b) => b - a)
              .map((i) => {
                const filled = percentages[i] || 0
                return (
                  <View key={`${i}-rate`} style={ds.barRow}>
                    <DText variant='bodyStrong' style={ds.barLabel}>{i}</DText>
                    <Icon name='star' size={14} color={c.saffron} />
                    <View style={[ds.track, { backgroundColor: c.surfaceSunken }]}>
                      <View style={[ds.fill, { width: `${filled}%`, backgroundColor: c.saffron }]} />
                    </View>
                    <DText variant='caption' color='inkMuted' style={ds.percent}>{parseInt(filled)}%</DText>
                  </View>
                )
              })}
          </Card>

          <SectionHead title={t('titleReviews')} />
          <ChipRow style={{ paddingHorizontal: 0 }}>
            {filterOptions.map((item) => (
              <Chip key={item.key} label={item.label} selected={sortBy === item.key} onPress={() => setSortBy(item.key)} />
            ))}
          </ChipRow>
          {sorted.map((review) => (
            <ReviewCard
              key={review._id}
              name={review.order?.user?.name}
              description={review.description}
              rating={review.rating}
              date={calculateDaysAgo(review.createdAt)}
            />
          ))}
          {sorted.length === 0 && (
            <Card style={ds.empty}>
              <Icon name='star' size={36} color={c.inkMuted} />
              <DText variant='h3' align='center'>{t('noReviewsYet', 'No Reviews Yet')}</DText>
              <DText variant='body' color='inkMuted' align='center'>
                {t('noReviewsYetDescription', 'Once reviews are shared, they will appear here.')}
              </DText>
            </Card>
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  )
}

const ds = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  body: { padding: space[4], paddingTop: space[2], gap: space[4], paddingBottom: space[8] },
  summary: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[3] },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  barLabel: { width: 14, textAlign: 'right' },
  track: { flex: 1, height: 6, borderRadius: radius.pill, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radius.pill },
  percent: { minWidth: 36, textAlign: 'right' },
  empty: { alignItems: 'center', gap: space[2] }
})

export default Reviews
