import React from 'react'
import { StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { Icon, Press, radius, space, useDastras } from '../../ui/dastras'

// One row of 1..5 stars; readOnly renders the same row without taps.
const StarRating = ({ value = 0, onChange, readOnly = false, numberOfStars = 5 }) => {
  const { t } = useTranslation()
  const { c } = useDastras()
  return (
    <View style={ds.stars}>
      {Array.from({ length: numberOfStars }, (_, i) => i + 1).map((index) => {
        const on = index <= value
        return (
          <Press
            key={`star-${index}`}
            disabled={readOnly}
            accessibilityRole='button'
            accessibilityLabel={`${t('dsRate')} ${index}`}
            onPress={() => onChange?.(index)}
            style={[ds.star, { backgroundColor: on ? c.saffron : c.surfaceSunken }]}
          >
            <Icon name='star' size={26} strokeWidth={2} color={on ? c.onSaffron : c.inkMuted} />
          </Press>
        )
      })}
    </View>
  )
}

const ds = StyleSheet.create({
  stars: { flexDirection: 'row', justifyContent: 'space-between', gap: space[2] },
  star: { flex: 1, height: 52, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' }
})

export default StarRating
