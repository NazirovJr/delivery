import React, { useLayoutEffect, useState } from 'react'
import { View, StatusBar, StyleSheet } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTranslation } from 'react-i18next'
import { mapsAvailable } from '@dastras/core'
import MapFallback from '../../components/MapFallback/MapFallback'
import PinMap from '../../components/Address/PinMap'
import { setPickedPoint } from '../../utils/errand'
import { AppBar, Button, DText, Icon, SheetRibbon, radius, space, useDastras } from '../../ui/dastras'

// Map with a fixed pin: the centre of the map is the chosen point (used for the parcel pickup).
export default function PickPoint({ navigation, route }) {
  const { t } = useTranslation()
  const { c, shadow } = useDastras()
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
          : <PinMap overlap={space[6]} initialRegion={region} onRegionChangeComplete={setRegion} />}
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
  sheet: { marginTop: -space[6], borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: space[5], paddingTop: space[6], gap: space[3] }
})
