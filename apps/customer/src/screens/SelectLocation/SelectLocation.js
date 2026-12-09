import React, { useState, useContext, useLayoutEffect, useEffect, useRef } from 'react'
import { View, StatusBar, Linking, StyleSheet } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import MapView, { PROVIDER_GOOGLE } from 'react-native-maps'
import { useNavigation } from '@react-navigation/native'
import { useLocation } from '../../ui/hooks'
import { FlashMessage } from '../../ui/FlashMessage/FlashMessage'
import darkMapStyle from '../../utils/DarkMapStyles'
import analytics from '../../utils/analytics'
import { customMapStyle } from '../../utils/customMapStyles'
import { useTranslation } from 'react-i18next'
import ModalDropdown from '../../components/Picker/ModalDropdown'
import { mapsAvailable } from '@dastras/core'
import MapFallback from '../../components/MapFallback/MapFallback'
import { LocationContext } from '../../context/Location'
import { AppBar, Button, DText, Icon, SheetRibbon, radius, space, useDastras } from '../../ui/dastras'

// Last-resort fallback only — the map centers on the user's known location first.
const LATITUDE = 32.953491
const LONGITUDE = 35.211990
const LATITUDE_DELTA = 0.02
const LONGITUDE_DELTA = 0.02

export default function SelectLocation(props) {

  const Analytics = analytics()

  const { t } = useTranslation()
  const { longitude, latitude } = props?.route.params || {}
  const { c, scheme, shadow } = useDastras()
  const navigation = useNavigation()
  const inset = useSafeAreaInsets()
  const [loading, setLoading] = useState(false)
  const mapRef = useRef()
  const { getCurrentLocation, getLocationPermission } = useLocation()
  const { location } = useContext(LocationContext)

  const [coordinates, setCoordinates] = useState({
    latitude: latitude || location?.latitude || LATITUDE,
    longitude: longitude || location?.longitude || LONGITUDE,
    latitudeDelta: (latitude || location?.latitude) ? 0.003 : LATITUDE_DELTA,
    longitudeDelta: (longitude || location?.longitude) ? 0.003 : LONGITUDE_DELTA
  })
  const [modalVisible, setModalVisible] = useState(false)

  useEffect(() => {
    async function Track() {
      await Analytics.track(Analytics.events.NAVIGATE_TO_SELECTLOCATION)
    }
    Track()
  }, [])

  useLayoutEffect(() => {
    navigation.setOptions({ headerShown: false })
  }, [navigation])

  const setCurrentLocation = async () => {
    setLoading(true)
    const { status, canAskAgain } = await getLocationPermission()
    if (status !== 'granted' && !canAskAgain) {
      FlashMessage({
        message: t('locationPermissionMessage'),
        onPress: async () => {
          await Linking.openSettings()
        }
      })
      setLoading(false)
      return
    }
    const { error, coords, message } = await getCurrentLocation()
    if (error) {
      FlashMessage({
        message
      })
      setLoading(false)
      return
    }
    setLoading(false)
    navigation.navigate('AddNewAddress', {
      latitude: coords.latitude,
      longitude: coords.longitude,
      prevScreen: props?.route?.params?.prevScreen ? props?.route?.params?.prevScreen : null
    })
  }

  const onRegionChangeComplete = (coords) => {
    setCoordinates({
      ...coords
    })
  }

  const onItemPress = (city) => {
    setModalVisible(false)
    navigation.navigate('AddNewAddress', {
      latitude: +city.latitude,
      longitude: +city.longitude,
      prevScreen: props?.route?.params?.prevScreen ? props?.route?.params?.prevScreen : null
    })
  }

  const goBack = () => {
    if (navigation.canGoBack()) navigation.goBack()
    else if (props?.route?.params?.prevScreen) navigation.navigate(props.route.params.prevScreen)
  }

  return (
    <View style={{ flex: 1, backgroundColor: c.surface }}>
      <StatusBar barStyle='dark-content' />
      <View style={{ paddingTop: inset.top }}>
        <AppBar title={t('setLocation')} onBack={goBack} backLabel={t('dsBack')} />
      </View>
      <View style={{ flex: 1 }}>
        {!mapsAvailable() ? <MapFallback message={t('mapUnavailableCity')} /> : <>
        <MapView
          ref={mapRef}
          initialRegion={coordinates}
          region={coordinates}
          style={{ flex: 1 }}
          provider={PROVIDER_GOOGLE}
          showsTraffic={false}
          // The sheet overlaps the map by space[6]; keep the controls and logo above it.
          mapPadding={{ top: 0, right: 0, bottom: space[6], left: 0 }}
          maxZoomLevel={15}
          customMapStyle={scheme === 'dark' ? darkMapStyle : customMapStyle}
          onRegionChangeComplete={onRegionChangeComplete}
        />
        <View style={ds.pin} pointerEvents='none'>
          <Icon name='pin' size={40} color={c.blue} />
        </View>
        </>}
      </View>
      <View style={[ds.sheet, shadow.float, { backgroundColor: c.surfaceRaised, paddingBottom: Math.max(inset.bottom, space[4]) }]}>
        <SheetRibbon />
        <DText variant='h2'>{t('selectLocation')}</DText>
        <View style={{ gap: space[2] }}>
          <Button variant='primary' size='lg' block icon='pin' label={t('useCurrentLocation')} loading={loading} disabled={loading} onPress={setCurrentLocation} />
          <Button variant='quiet' size='lg' block icon='search' label={t('browseCities')} onPress={() => setModalVisible(true)} />
        </View>
      </View>

      <ModalDropdown visible={modalVisible} onItemPress={onItemPress} onClose={() => setModalVisible(false)} />
    </View>
  )
}

const ds = StyleSheet.create({
  pin: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', paddingBottom: 40 + space[6] },
  sheet: { marginTop: -space[6], borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: space[5], paddingTop: space[6], gap: space[4] }
})
