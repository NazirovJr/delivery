import React from 'react'
import { StyleSheet, View } from 'react-native'
import { SkeletonBlock } from '../../ui/designSystem'
import { space } from '../../ui/dastras'

export const CheckoutSkeleton = () => (
  <View style={ds.root}>
    {[0, 1, 2].map((part) => (
      <View key={part} style={ds.part}>
        <SkeletonBlock width='35%' height={20} borderRadius={8} />
        <SkeletonBlock height={96} borderRadius={14} />
      </View>
    ))}
  </View>
)

const ds = StyleSheet.create({
  root: { padding: space[4], gap: space[5] },
  part: { gap: space[2] }
})
