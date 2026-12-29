import React, { ReactNode, useEffect, useRef, useState } from "react";
import { Animated, Image, StyleSheet, View } from "react-native";
import { colors } from "./tokens";

// The same picture, width and color as `expo-splash-screen` in app.config.js, so the change is not visible.
const WORDMARK = require("./images/splashWordmark.png");

export type StartScreenProps = {
  ready: boolean;
  /** The screen is drawn: hide the native splash here. */
  onShown: () => void;
  children?: ReactNode;
};

/** The app starts under this screen; it goes as soon as the app is ready, with no minimum time. */
export function StartScreen({ ready, onShown, children }: StartScreenProps) {
  const [done, setDone] = useState(false);
  const opacity = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!ready) return;
    Animated.timing(opacity, { toValue: 0, duration: 200, useNativeDriver: true }).start(() => setDone(true));
  }, [ready, opacity]);

  return (
    <View style={styles.root}>
      {children}
      {!done && (
        <Animated.View style={[StyleSheet.absoluteFill, styles.cover, { opacity }]} onLayout={onShown}>
          <Image source={WORDMARK} style={styles.wordmark} resizeMode="contain" fadeDuration={0} accessibilityLabel="Dastras" />
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  cover: { alignItems: "center", justifyContent: "center", backgroundColor: colors.light.saffron },
  wordmark: { width: 180, height: 30 },
});
