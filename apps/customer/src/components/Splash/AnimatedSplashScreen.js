import * as SplashScreen from 'expo-splash-screen'
import React, { useEffect, useRef, useState } from 'react'
import { Animated, Image, StyleSheet, View } from 'react-native'
import { colors } from '../../ui/dastras'

// The same picture, size and color as the native splash (app.config.js), so the change is not visible
const WORDMARK = require('../../../assets/splashWordmark.png')

SplashScreen.preventAutoHideAsync().catch(() => {})

// The app starts under the splash; the splash goes as soon as the app is ready, with no minimum time.
export default function AnimatedSplashScreen({ ready = false, children }) {
  const [done, setDone] = useState(false)
  const opacity = useRef(new Animated.Value(1)).current

  useEffect(() => {
    if (!ready) return
    Animated.timing(opacity, { toValue: 0, duration: 200, useNativeDriver: true }).start(() => setDone(true))
  }, [ready, opacity])

  return (
    <View style={styles.root}>
      {children}
      {!done && (
        <Animated.View style={[StyleSheet.absoluteFill, styles.splash, { opacity }]} onLayout={() => SplashScreen.hideAsync().catch(() => {})}>
          <Image source={WORDMARK} style={styles.wordmark} resizeMode='contain' accessibilityLabel='Dastras' />
        </Animated.View>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  splash: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.light.saffron },
  wordmark: { width: 180, height: 30 }
})
