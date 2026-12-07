import React, { useEffect, useRef } from 'react'
import { Animated } from 'react-native'
import { radius, useDastras } from '../../../ui/dastras'

// Pulsing placeholder block on the kit's sunken surface colour.
const Bone = ({ width = '100%', height = 16, borderRadius = radius.xs, style }) => {
  const { c } = useDastras()
  const opacity = useRef(new Animated.Value(0.5)).current

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 1, duration: 650, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.5, duration: 650, useNativeDriver: true })
      ])
    )
    loop.start()
    return () => loop.stop()
  }, [opacity])

  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility='no-hide-descendants'
      style={[{ width, height, borderRadius, opacity, backgroundColor: c.surfaceSunken }, style]}
    />
  )
}

export default Bone
