import React from 'react'
import { View, StyleSheet, Dimensions } from 'react-native'
import { DText, radius, space, useDastras } from '../../../ui/dastras'
const { height: HEIGHT } = Dimensions.get('window')
const MESSAGE_TOP = HEIGHT / 2
export const MessageComponent = props => {
  const { c, shadow } = useDastras()
  return (
    <View accessibilityRole='alert' accessibilityLiveRegion='polite' style={[styles.flashMessage, { backgroundColor: c.navy }, shadow.float]}>
      <DText variant='bodyStrong' align='center' numberOfLines={8} style={{ color: c.onNavy }}>
        {props?.message.message}
      </DText>
    </View>
  )
}

const styles = StyleSheet.create({
  flashMessage: {
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    top: MESSAGE_TOP,
    borderRadius: radius.md,
    marginHorizontal: space[5],
    paddingHorizontal: space[4],
    paddingVertical: space[3]
  }
})
