import React from 'react'
import { StyleSheet, View } from 'react-native'
import { SkeletonBlock } from '../../ui/designSystem'
import { radius, space, useDastras } from '../../ui/dastras'
import { scale } from '../../utils/scaling'

function RestaurantDetailSkeleton() {
  const { c } = useDastras()

  return (
    <View style={[styles.flex, { backgroundColor: c.surface }]}>
      <SkeletonBlock width='100%' height={scale(200)} borderRadius={0} />
      <View style={[styles.sheet, { backgroundColor: c.surface }]}>
        <SkeletonBlock width='60%' height={scale(28)} borderRadius={radius.xs} />
        <SkeletonBlock width='80%' height={scale(16)} borderRadius={radius.xs} />
        <View style={styles.row}>
          {[0, 1, 2].map((i) => (
            <SkeletonBlock key={i} width={scale(80)} height={scale(28)} borderRadius={radius.pill} />
          ))}
        </View>
      </View>

      <View style={styles.section}>
        <SkeletonBlock width={scale(120)} height={scale(24)} borderRadius={radius.xs} />
        <View style={styles.row}>
          {[0, 1].map((i) => (
            <SkeletonBlock key={i} width={scale(160)} height={scale(190)} borderRadius={radius.md} />
          ))}
        </View>
      </View>

      <View style={styles.section}>
        <SkeletonBlock width={scale(180)} height={scale(24)} borderRadius={radius.xs} />
        <View style={styles.grid}>
          {[0, 1, 2, 3].map((i) => (
            <SkeletonBlock key={i} width='47.5%' height={scale(130)} borderRadius={radius.md} />
          ))}
        </View>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  sheet: {
    marginTop: -radius.xl,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    padding: space[4],
    paddingTop: space[6],
    gap: space[2]
  },
  section: { paddingHorizontal: space[4], paddingTop: space[4], gap: space[3] },
  row: { flexDirection: 'row', gap: space[2] },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space[3] }
})

export default RestaurantDetailSkeleton
