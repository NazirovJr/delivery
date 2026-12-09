import React, { useLayoutEffect, useState } from 'react'
import { View, StatusBar, StyleSheet } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import MapView, { PROVIDER_GOOGLE } from 'react-native-maps'
import { useTranslation } from 'react-i18next'
import { mapsAvailable } from '@dastras/core'
import MapFallback from '../../components/MapFallback/MapFallback'
import { customMapStyle } from '../../utils/customMapStyles'
import darkMapStyle from '../../utils/DarkMapStyles'
import { setPickedPoint } from '../../utils/errand'
import { AppBar, Button, DText, Icon, SheetRibbon, radius, space, useDastras } from '../../ui/dastras'

// Map with a fixed pin: the centre of the map is the chosen point (used for the parcel pickup).
export default function PickPoint({ navigation, route }) {
  const { t } = useTranslation()
  const { c, scheme, shadow } = useDastras()
  const inset = useSafeAreaInsets()
  const { latitude, longitude } = route.params || {}
  const [region, setRegion] = useState({ latitude, longitude, latitudeDelta: 0.004, longitudeDelta: 0.004 })

  useLayoutEffect(() => {
    navigation.setOptions({ headerShown: false })
  }, [navigation])

  const confirm = () => {
    setPickedPoint({ latitude: region.latitude, longitude: region.longitude })
    navigation.goBack()
  }

  return (
    <View style={{ flex: 1, backgroundColor: c.surface }}>
      <StatusBar barStyle='dark-content' />
      <View style={{ paddingTop: inset.top }}>
        <AppBar title={t('errandPickTitle')} onBack={() => navigation.goBack()} backLabel={t('dsBack')} />
      </View>
      <View style={{ flex: 1 }}>
        {!mapsAvailable()
          ? <MapFallback message={t('mapPreviewUnavailable')} />
          : (
            <>
              <MapView
                style={{ flex: 1 }}
                initialRegion={region}
                provider={PROVIDER_GOOGLE}
                mapPadding={{ top: 0, right: 0, bottom: space[6], left: 0 }}
                maxZoomLevel={18}
                customMapStyle={scheme === 'dark' ? darkMapStyle : customMapStyle}
                onRegionChangeComplete={setRegion}
              />
              <View style={ds.pin} pointerEvents='none'>
                <Icon name='pin' size={40} color={c.blue} />
              </View>
            </>
            )}
      </View>
      <View style={[ds.sheet, shadow.float, { backgroundColor: c.surfaceRaised, paddingBottom: Math.max(inset.bottom, space[4]) }]}>
        <SheetRibbon />
        <DText variant='caption' color='inkMuted'>{t('errandPickHint')}</DText>
        <Button variant='primary' size='lg' block label={t('errandPickConfirm')} onPress={confirm} />
      </View>
    </View>
  )
}

const ds = StyleSheet.create({
  pin: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', paddingBottom: 40 + space[6] },
  sheet: { marginTop: -space[6], borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: space[5], paddingTop: space[6], gap: space[3] }
})
