import React from 'react'
import { View, StyleSheet } from 'react-native'
import { Card, DText, Icon, space, useDastras } from '../../ui/dastras'

const RatingStars = ({ rating, size = 16 }) => {
  const { c } = useDastras()
  return (
    <View style={ds.stars}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Icon key={n} name='star' size={size} color={n <= rating ? c.saffron : c.line} />
      ))}
    </View>
  )
}

const ReviewCard = ({ name, rating, description, date }) => (
  <Card style={ds.card}>
    <View style={ds.head}>
      <DText variant='bodyStrong' numberOfLines={1} style={{ flexShrink: 1 }}>{name}</DText>
      <DText variant='caption' color='inkMuted'>{date}</DText>
    </View>
    <RatingStars rating={rating} />
    {!!description && <DText variant='body' color='inkMuted' numberOfLines={5}>{description}</DText>}
  </Card>
)

const ds = StyleSheet.create({
  card: { gap: space[2] },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space[3] },
  stars: { flexDirection: 'row', gap: 2 }
})

export default ReviewCard
