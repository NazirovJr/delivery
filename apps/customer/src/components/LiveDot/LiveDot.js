import React, { memo, useEffect, useRef } from 'react'
import { Animated, Easing, StyleSheet, View } from 'react-native'

import { scale } from '../../utils/scaling'

const LiveDot = memo(function LiveDot({ color, animate }) {
  const pulse = useRef(new Animated.Value(0)).current

  useEffect(() => {
    if (!animate) {
      pulse.setValue(0)
      return
    }
    const loop = Animated.loop(
      Animated.timing(pulse, {
        toValue: 1,
        duration: 1400,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true
      })
    )
    loop.start()
    return () => loop.stop()
  }, [animate, pulse])

  return (
    <View style={liveDotStyles.wrap}>
      <Animated.View
        style={[
          liveDotStyles.ring,
          {
            backgroundColor: color,
            opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.55, 0] }),
            transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 2.6] }) }]
          }
        ]}
      />
      <View style={[liveDotStyles.core, { backgroundColor: color }]} />
    </View>
  )
})

const liveDotStyles = StyleSheet.create({
  wrap: {
    width: scale(8),
    height: scale(8),
    alignItems: 'center',
    justifyContent: 'center'
  },
  ring: {
    position: 'absolute',
    width: scale(8),
    height: scale(8),
    borderRadius: scale(4)
  },
  core: {
    width: scale(7),
    height: scale(7),
    borderRadius: scale(3.5)
  }
})

export default LiveDot
