import React from 'react'
import { ActivityIndicator } from 'react-native'
import { useDastras } from '../../ui/dastras'

function Spinner({ size = 'large', backColor, spinnerColor }) {
  const { c } = useDastras()
  return <ActivityIndicator animating size={size} color={spinnerColor || c.blue} style={{ flex: 1, backgroundColor: backColor }} />
}
export default Spinner
