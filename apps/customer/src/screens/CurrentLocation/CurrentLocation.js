import React, { useContext, useEffect, useRef, useState } from 'react'
import { View, Linking, Platform, StatusBar, ActivityIndicator, StyleSheet, Alert, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useLocation } from '../../ui/hooks'
import { FlashMessage } from '../../ui/FlashMessage/FlashMessage'
import analytics from '../../utils/analytics'
import { useTranslation } from 'react-i18next'
import MapView, { PROVIDER_DEFAULT, Polygon, Marker } from 'react-native-maps'
import { mapsAvailable } from '@dastras/core'
import MapFallback from '../../components/MapFallback/MapFallback'
import ModalDropdown from '../../components/Picker/ModalDropdown'
import { LocationContext } from '../../context/Location'
import useGeocoding from '../../ui/hooks/useGeocoding'
import ForceUpdate from '../../components/Update/ForceUpdate'
import { checkLocationInCities } from '../../utils/locationUtil'

import useNetworkStatus from '../../utils/useNetworkStatus'
import ErrorView from '../../components/ErrorView/ErrorView'
import useWatchLocation from '../../ui/hooks/useWatchLocation'
import { Atlas, Button, DText, Icon, Spinner, Wordmark, radius, space, useDastras } from '../../ui/dastras'

export default function CurrentLocation() {
  const Analytics = analytics()
  const { permission, onRequestPermission } = useWatchLocation()
  const { t } = useTranslation()
  const [loading, setLoading] = useState(false)
  const [isCheckingZone, setIsCheckingZone] = useState(false)
  const { c, shadow } = useDastras()
  const insets = useSafeAreaInsets()
  const { height } = useWindowDimensions()
  const { getCurrentLocation, getLocationPermission } = useLocation()
  const [citiesModalVisible, setCitiesModalVisible] = useState(false)
  const [currentLocation, setCurrentLocation] = useState(null)
  const [isInitialLoading, setIsInitialLoading] = useState(true)

  const { getAddress } = useGeocoding()
  const cityChosen = useRef(false)

  const { cities, location, setLocation, isLocationLoaded } = useContext(LocationContext)

  const checkLocationPermission = async () => {
    setLoading(true)
    const { status, canAskAgain } = await getLocationPermission()

    if (status === 'granted') {
      setLoading(false)
    } else if (status === 'denied') {
      // Permission denied but can ask again
      // Show the Allow Location screen
    } else if (status === 'blocked') {
      Alert.alert('Location Permission Blocked', 'Please enable location services in your device settings.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Open Settings', onPress: () => Linking.openSettings() }
      ])
      setLoading(false)
    } else {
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
    }
  }

  const filterCities = () => {
    let newCities = cities?.filter((city) => !isNaN(city.latitude) && !isNaN(city.longitude))
    return newCities
  }

  // A chosen zone needs no geocoding: its own name is the address
  const handleMarkerPress = ({ name, latitude, longitude }) => {
    cityChosen.current = true
    setCitiesModalVisible(false)
    setLocation({ label: 'Location', deliveryAddress: name, latitude, longitude, city: name })
  }

  const selectPoint = async ({ latitude, longitude }) => {
    setIsCheckingZone(true)
    const fallback = checkLocationInCities({ latitude, longitude }, filterCities() || [])?.name || t('errandPickTitle')
    let response = { formattedAddress: fallback, city: fallback }
    try {
      response = await getAddress(latitude, longitude)
    } catch {
      // already logged by getAddress
    }
    setIsCheckingZone(false)
    // A city picked meanwhile wins over a slow geocoding answer
    if (cityChosen.current) return
    setLocation({ label: 'Location', deliveryAddress: response.formattedAddress, latitude, longitude, city: response.city })
  }

  function checkCityMatch() {
    if (currentLocation && checkLocationInCities(currentLocation, filterCities() || [])) selectPoint(currentLocation)
  }

  async function getCurrentLocationOnStart() {
    setLoading(true)

    // Handle permission request result
    if (!permission || !isLocationLoaded) return

    if (!permission.granted) {
      setLoading(false)
      return
    }

    if (location) {
      setLoading(false)
      return
    }

    // Permission is granted, continue with location logic
    const { error, coords } = await getCurrentLocation()

    if (error) {
      setLoading(false)
      return
    }

    const userLocation = {
      latitude: coords.latitude,
      longitude: coords.longitude
    }

    setCurrentLocation(userLocation)
    setLoading(false)
  }

  async function onRequestPermissionHandler() {
    const permission_response = await onRequestPermission()

    // ❌ Permanently denied (cannot ask again)
    if (!permission_response?.canAskAgain) {
      // Optionally prompt user to open settings
      if (Platform.OS === 'ios') {
        Linking.openURL('app-settings:') // iOS deep link to app settings
      } else {
        Linking.openSettings() // Android
      }

      return
    }
  }

  useEffect(() => {
    async function Track() {
      await Analytics.track(Analytics.events.NAVIGATE_TO_CURRENTLOCATION)
    }
    Track()
    checkLocationPermission()
  }, [])

  useEffect(() => {
    getCurrentLocationOnStart()
  }, [permission, isLocationLoaded, location])

  useEffect(() => {
    checkCityMatch()
  }, [currentLocation, cities])

  // Add a small delay to prevent flashing of permission screen
  useEffect(() => {
    const timer = setTimeout(() => {
      setIsInitialLoading(false)
    }, 1000) // Wait 1 second before showing permission screen

    return () => clearTimeout(timer)
  }, [])

  const initialRegion = {
    latitude: 16.10966,
    longitude: 71.41271,
    latitudeDelta: 130,
    longitudeDelta: 130
  }

  const { isConnected: connect, setIsConnected: setConnect } = useNetworkStatus()
  if (!connect) return <ErrorView refetchFunctions={[]} />

  return !currentLocation && !isInitialLoading ? (
    <View style={{ flex: 1, backgroundColor: c.surface }}>
      <StatusBar barStyle='light-content' />
      <View style={[ds.hero, { backgroundColor: c.navy, paddingTop: insets.top }]}>
        <Atlas kind='abr' scale={1.3} height={height * 0.6} style={StyleSheet.absoluteFill} />
        <View style={[ds.plaque, shadow.float, { backgroundColor: c.navy }]}>
          <Wordmark size='lg' tone='saffron' />
        </View>
      </View>
      <View style={[ds.sheet, { backgroundColor: c.surface, paddingBottom: space[5] + insets.bottom }]}>
        <DText variant='h1'>{t('dsLocTitle')}</DText>
        <DText variant='bodyLg' color='inkMuted' style={{ marginTop: space[2] }}>{t('dsLocText')}</DText>
        <View style={{ marginTop: 'auto', gap: space[2] }}>
          <Button variant='primary' size='lg' block icon='pin' label={t('dsLocAllow')} onPress={onRequestPermissionHandler} />
          <Button variant='ghost' block label={t('dsLocPickCity')} onPress={() => setCitiesModalVisible(true)} />
        </View>
      </View>
      <ModalDropdown visible={citiesModalVisible} onItemPress={handleMarkerPress} onClose={() => setCitiesModalVisible(false)} />
    </View>
  ) : (
    <View style={{ flex: 1, backgroundColor: c.surface }}>
      <StatusBar barStyle='dark-content' />
      <View style={{ flex: 1 }}>
        <View style={ds.map}>
          {!mapsAvailable() ? <MapFallback message={t('mapUnavailableCity')} /> : (
          <MapView style={{ flex: 1 }} provider={PROVIDER_DEFAULT} region={initialRegion}>
            {currentLocation && <Marker coordinate={currentLocation} onPress={() => selectPoint(currentLocation)} />}

            {filterCities()?.map((city) => (
              <React.Fragment key={city?.id}>
                <Marker
                  coordinate={{
                    latitude: city?.latitude,
                    longitude: city?.longitude
                  }}
                  onPress={() =>
                    handleMarkerPress({
                      name: city?.name,
                      latitude: city?.latitude,
                      longitude: city?.longitude
                    })
                  }
                >
                  <View style={ds.marker}>
                    <Icon name='pin' size={32} color={c.blue} />
                    <DText variant='label' style={{ color: '#0c1a4f' }}>{city?.name}</DText>
                  </View>
                </Marker>

                {city?.location && city?.location?.coordinates && city?.location?.coordinates[0] && (
                  <Polygon
                    coordinates={city?.location?.coordinates[0].map((coord) => ({
                      latitude: coord[1],
                      longitude: coord[0]
                    }))}
                    strokeColor={c.blue}
                    fillColor='rgba(28, 63, 183, 0.15)'
                    strokeWidth={2}
                  />
                )}
              </React.Fragment>
            ))}
          </MapView>
          )}
        </View>

        <View style={[ds.sheet, { backgroundColor: c.surface, paddingBottom: space[5] + insets.bottom }]}>
          {loading && <View style={ds.loading}><Spinner /></View>}
          <DText variant='h1'>{t('welcomeScreen')}</DText>
          <DText variant='bodyLg' color='inkMuted' style={{ marginTop: space[2] }}>{t('enategaUseYourLocationMessage')}</DText>
          <View style={{ marginTop: 'auto' }}>
            <Button variant='primary' size='lg' block icon='pin' label={t('exploreYallaCities')} onPress={() => setCitiesModalVisible(true)} />
          </View>
        </View>
      </View>

      {isCheckingZone && (
        <View
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(12, 26, 79, 0.7)',
            justifyContent: 'center',
            alignItems: 'center',
            zIndex: 9999
          }}
        >
          <ActivityIndicator size='large' color={c.saffron} />
        </View>
      )}

      <ForceUpdate />

      <ModalDropdown visible={citiesModalVisible} onItemPress={handleMarkerPress} onClose={() => setCitiesModalVisible(false)} />
    </View>
  )
}

const ds = StyleSheet.create({
  map: { height: '62%' },
  marker: { alignItems: 'center' },
  loading: { position: 'absolute', top: space[4], right: space[5] },
  hero: { height: '60%', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  plaque: { borderRadius: radius.lg, paddingVertical: space[4], paddingHorizontal: space[6], alignItems: 'center' },
  sheet: { flex: 1, marginTop: -space[8], borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: space[5], paddingTop: space[8] }
})
