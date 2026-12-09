import React, { useState, useLayoutEffect, useEffect } from 'react'
import { View, StatusBar, StyleSheet } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import MapView, { PROVIDER_DEFAULT } from 'react-native-maps'
import { mapsAvailable } from '@dastras/core'
import MapFallback from '../../components/MapFallback/MapFallback'
import analytics from '../../utils/analytics'
import { useTranslation } from 'react-i18next'
import { AppBar, Button, Icon, space, useDastras } from '../../ui/dastras'

const LATITUDE = 33.7001019
const LONGITUDE = 72.9735978
const LATITUDE_DELTA = 0.0022
const LONGITUDE_DELTA = 0.0021

export default function FullMap(props) {
  const Analytics = analytics()

  const latitude = props?.route.params.latitude ?? LATITUDE
  const longitude = props?.route.params.longitude ?? LONGITUDE
  const { t } = useTranslation()
  const { c, scheme } = useDastras()
  const inset = useSafeAreaInsets()

  const [mapMargin, setMapMargin] = useState(1)
  const [region, setRegion] = useState({
    latitude: latitude,
    latitudeDelta: LATITUDE_DELTA,
    longitude: longitude,
    longitudeDelta: LONGITUDE_DELTA
  })
  const backScreen = props?.route.params.currentScreen ?? null
  useEffect(() => {
    async function Track() {
      await Analytics.track(Analytics.events.NAVIGATE_TO_FORGOTPASSWORD)
    }
    Track()
  }, [])
  useLayoutEffect(() => {
    props?.navigation.setOptions({
      headerShown: false
    })
  }, [props?.navigation])

  function setMargin() {
    setMapMargin(0)
  }

  function onSave() {
    if (backScreen === 'NewAddress') {
      props?.navigation.navigate('NewAddress', { regionChange: region })
    } else if (backScreen === 'EditAddress') {
      props?.navigation.navigate('EditAddress', { regionChange: region })
    }
  }

  return (
    <View style={[ds.flex, { backgroundColor: c.surface, paddingTop: inset.top }]}>
      <StatusBar barStyle={scheme === 'dark' ? 'light-content' : 'dark-content'} />
      <AppBar title={t('addAddress')} onBack={() => props?.navigation.goBack()} backLabel={t('dsBack')} />
      {!mapsAvailable() ? (
        <MapFallback message={t('mapUnavailablePick')} onBack={() => props?.navigation.goBack()} />
      ) : (<>
      <View style={ds.flex}>
        <MapView
          style={[ds.flex, { marginTop: mapMargin }]}
          initialRegion={region}
          loadingEnabled={true}
          onRegionChangeComplete={setRegion}
          showsUserLocation={true}
          provider={PROVIDER_DEFAULT}
          showsMyLocationButton
          onMapReady={setMargin}
          showsTraffic={false}
          region={region}
        />
        <View pointerEvents='none' style={ds.pin}>
          <Icon name='pin' size={40} color={c.blue} />
        </View>
      </View>
      <View style={[ds.footer, { paddingBottom: space[4] + inset.bottom }]}>
        <Button variant='primary' size='lg' block label={t('dsSave')} onPress={onSave} />
      </View>
      </>)}
    </View>
  )
}

const ds = StyleSheet.create({
  flex: { flex: 1 },
  // Offset by the pin height so its tip sits at the map centre.
  pin: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', paddingBottom: 40 },
  footer: { paddingHorizontal: space[4], paddingTop: space[3] }
})
