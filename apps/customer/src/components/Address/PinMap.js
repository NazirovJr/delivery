import React, { forwardRef } from 'react'
import { View, StyleSheet } from 'react-native'
import MapView, { PROVIDER_GOOGLE } from 'react-native-maps'
import { customMapStyle } from '../../utils/customMapStyles'
import darkMapStyle from '../../utils/DarkMapStyles'
import { Icon, useDastras } from '../../ui/dastras'

// Map with a fixed pin: the map moves under it and its centre is the chosen point.
// `overlap` is how far the sheet below covers the map.
const PinMap = forwardRef(function PinMap({ overlap = 0, ...props }, ref) {
  const { c, scheme } = useDastras()
  return (
    <View style={{ flex: 1 }}>
      <MapView
        ref={ref}
        style={{ flex: 1 }}
        provider={PROVIDER_GOOGLE}
        customMapStyle={scheme === 'dark' ? darkMapStyle : customMapStyle}
        mapPadding={{ top: 0, right: 0, bottom: overlap, left: 0 }}
        maxZoomLevel={19}
        toolbarEnabled={false}
        rotateEnabled={false}
        pitchEnabled={false}
        {...props}
      />
      <View style={[ds.pin, { paddingBottom: 40 + overlap }]} pointerEvents='none'>
        <Icon name='pin' size={40} color={c.blue} />
      </View>
    </View>
  )
})

const ds = StyleSheet.create({
  pin: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' }
})

export default PinMap
