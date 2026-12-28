import React from 'react'
import { StyleSheet, View } from 'react-native'
import { SkeletonBlock } from '../../ui/designSystem'
import { space, useDastras } from '../../ui/dastras'
import { scale } from '../../utils/scaling'

function MenuSkeleton() {
  const { c } = useDastras()
  return (
    <View style={styles.box}>
      <View style={styles.chips}>
        {[0, 1, 2, 3].map((item) => (
          <SkeletonBlock key={item} width={scale(82)} height={scale(34)} borderRadius={scale(17)} />
        ))}
      </View>
      {[0, 1, 2, 3].map((item) => (
        <View key={item} style={[styles.row, { borderBottomColor: c.line }]}>
          <View style={styles.lines}>
            <SkeletonBlock width='65%' height={scale(17)} borderRadius={scale(6)} />
            <SkeletonBlock width='92%' height={scale(12)} borderRadius={scale(6)} />
            <SkeletonBlock width='32%' height={scale(14)} borderRadius={scale(6)} />
          </View>
          <SkeletonBlock width={scale(96)} height={scale(86)} borderRadius={scale(12)} />
        </View>
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  box: { flex: 1, padding: space[3], gap: space[3] },
  chips: { flexDirection: 'row', gap: space[2], overflow: 'hidden' },
  row: { minHeight: scale(106), flexDirection: 'row', gap: space[3], paddingVertical: space[2], borderBottomWidth: StyleSheet.hairlineWidth },
  lines: { flex: 1, gap: space[2], paddingTop: space[1] }
})

export default MenuSkeleton
