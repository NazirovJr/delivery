import React, { useState, useContext, useCallback, useLayoutEffect, useRef, useEffect } from 'react'
import { View, Alert, StatusBar, StyleSheet } from 'react-native'
import { LocationContext } from '../../context/Location'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import darkMapStyle from '../../utils/DarkMapStyles'
import { customMapStyle } from '../../utils/customMapStyles'
import { useTranslation } from 'react-i18next'
import SearchModal from '../../components/Address/SearchModal'
import ModalDropdown from '../../components/Picker/ModalDropdown'
import { useNavigation } from '@react-navigation/native'
import MapView, { PROVIDER_GOOGLE } from 'react-native-maps'
import { useLocation } from '../../ui/hooks'
import UserContext from '../../context/User'
import useGeocoding from '../../ui/hooks/useGeocoding'
import { requestLocationOrExplain } from '../../ui/hooks/useSetCurrentLocation'
import { AppBar, Button, DText, Icon, IconButton, Press, SheetRibbon, radius, space, useDastras } from '../../ui/dastras'
import { logger, mapsAvailable } from '@dastras/core'
import MapFallback from '../../components/MapFallback/MapFallback'

// Default location if current location can't be retrieved
const DEFAULT_LATITUDE = 39.496
const DEFAULT_LONGITUDE = 67.61
const LATITUDE_DELTA = 0.035
const LONGITUDE_DELTA = 0.035

export default function AddNewAddress(props) {
  const { isLoggedIn } = useContext(UserContext)
  const { getAddress } = useGeocoding()
  const [searchModalVisible, setSearchModalVisible] = useState(false)
  const [cityModalVisible, setCityModalVisible] = useState(false)
  const [mapReady, setMapReady] = useState(false)

  const params = props?.route.params || {}
  const { longitude, latitude, id, prevScreen } = params
  // Text and landmark belong to the address being edited; "add" screens spread the current location in too
  const savedAddress = id ? params.deliveryAddress : undefined
  const savedDetails = id ? params.details : undefined

  const { setLocation, location, cities } = useContext(LocationContext)
  const [initialLocation, setInitialLocation] = useState(() => {
    const start = latitude && longitude ? { latitude, longitude } : location || cities?.[0]
    return {
      latitude: Number(start?.latitude) || DEFAULT_LATITUDE,
      longitude: Number(start?.longitude) || DEFAULT_LONGITUDE
    }
  })

  // Weak geocoding (ZERO_RESULTS, no network) must not block the pin: the address is typed on the next screen
  const resolveAddress = async (lat, lng) => {
    try {
      const response = await getAddress(lat, lng)
      return { city: response.city || '', address: response.formattedAddress || '' }
    } catch (error) {
      logger.error('Error fetching address', error)
      return { city: '', address: '' }
    }
  }

  const [selectedValue, setSelectedValue] = useState({
    city: '',
    address: savedAddress || '',
    latitude: initialLocation.latitude,
    longitude: initialLocation.longitude
  })
  const mapRef = useRef()
  const geocodeSeq = useRef(0)
  const { t } = useTranslation()

  const { c, scheme, shadow } = useDastras()

  const inset = useSafeAreaInsets()
  const navigation = useNavigation()
  const { getCurrentLocation, getLocationPermission } = useLocation()

  // silent: the automatic jump on open, which never asks or complains
  const setCurrentLocation = async (silent) => {
    try {
      if (!silent && !(await requestLocationOrExplain(t))) return
      const { coords, error } = await getCurrentLocation({ preferStored: false })
      if (!error && coords) {
        // Update initial location and map view
        const newLocation = {
          latitude: coords.latitude,
          longitude: coords.longitude
        }
        
        setInitialLocation(newLocation)
        
        // Update selected value with geocoded address
        const seq = ++geocodeSeq.current
        const response = await resolveAddress(coords.latitude, coords.longitude)
        if (seq !== geocodeSeq.current) return
        setSelectedValue({
          city: response.city,
          address: response.address,
          latitude: coords.latitude,
          longitude: coords.longitude
        })

        // Animate map to current location
        if (mapRef.current) {
          mapRef.current.animateToRegion({
            latitude: coords.latitude,
            longitude: coords.longitude,
            latitudeDelta: LATITUDE_DELTA,
            longitudeDelta: LONGITUDE_DELTA
          }, 1000)
        }
      } else if (!silent) {
        // Handle error getting location
        Alert.alert(
          t('locationError'),
          t('unableToGetLocation'),
          [{ text: t('ok') }]
        )
      }
    } catch (error) {
      logger.error('Error setting current location', error)
      if (silent) return
      Alert.alert(
        t('locationError'),
        t('unableToGetLocation'),
        [{ text: t('ok') }]
      )
    }
  }

  useLayoutEffect(() => {
    navigation.setOptions({ headerShown: false })
  }, [navigation])

  // The pin stays on the point the previous screen passed; without one it starts at the device location if already allowed
  useEffect(() => {
    if (latitude && longitude) return
    getLocationPermission()
      .then(({ status }) => status === 'granted' && setCurrentLocation(true))
      .catch((error) => logger.error('Error reading location permission', error))
  }, [])

  const onSelectCity = (item) => {
    setCoordinates({
      latitude: +item.latitude,
      longitude: +item.longitude
    }, false)  // Don't tilt when selecting city
    setCityModalVisible(false)
  }

  const onRegionChangeComplete = useCallback(async (coordinates) => {
    // The point is taken at once, so Save never sends the previous pan's coordinates while geocoding
    setSelectedValue(prev => ({ ...prev, latitude: coordinates.latitude, longitude: coordinates.longitude }))
    const seq = ++geocodeSeq.current
    // Editing: while the pin stays on the saved point, keep the customer's own address text
    const onSavedPoint = savedAddress && Math.abs(coordinates.latitude - latitude) < 1e-4 && Math.abs(coordinates.longitude - longitude) < 1e-4
    const response = onSavedPoint ? { city: '', address: savedAddress } : await resolveAddress(coordinates.latitude, coordinates.longitude)
    // A slower answer for an earlier pan must not overwrite the current point
    if (seq !== geocodeSeq.current) return
    setSelectedValue({
      city: response.city,
      address: response.address,
      latitude: coordinates.latitude,
      longitude: coordinates.longitude
    })
  }, [])

  const setCoordinates = useCallback((location, shouldTilt = false) => {
    if (mapRef.current) {
      // Regular position change without tilt
      if (!shouldTilt) {
        mapRef.current.animateToRegion({
          latitude: location.latitude,
          longitude: location.longitude,
          latitudeDelta: 0.01, // Closer zoom, but not too close
          longitudeDelta: 0.01
        }, 500)
      } 
      // Optional 3D view with tilt
      else {
        mapRef.current.animateCamera({
          center: {
            latitude: location.latitude,
            longitude: location.longitude
          },
          pitch: 45,
          heading: 0,
          zoom: 18,
          altitude: 0
        }, { duration: 1000 })
      }
    }
  }, [])

  const onSelectLocation = () => {
    // Signed in, the place changes once the address is saved: leaving the next screen must not move the delivery
    if (!isLoggedIn) {
      setLocation({
        label: 'Location',
        // A guest only browses, so a point without geocoding text still needs a readable label
        deliveryAddress: selectedValue.address || t('errandPickTitle'),
        latitude: selectedValue.latitude,
        longitude: selectedValue.longitude,
        city: selectedValue.city
      })
    } else {
      navigation.navigate('SaveAddress', {
        locationData: {
          id,
          label: id ? params.label : undefined,
          deliveryAddress: selectedValue.address,
          details: savedDetails || '',
          latitude: selectedValue.latitude,
          longitude: selectedValue.longitude,
          city: selectedValue.city,
          prevScreen: prevScreen || null
        }
      })
      return
    }
    if (navigation.canGoBack()) {
      navigation.goBack()
    } else {
      navigation.navigate('Main')
    }
  }

  const goBack = () => {
    if (navigation.canGoBack()) navigation.goBack()
    else if (prevScreen) navigation.navigate(prevScreen)
  }

  const tilt = (pitch, zoom) => {
    if (mapRef.current) {
      mapRef.current.animateCamera({
        center: {
          latitude: selectedValue.latitude,
          longitude: selectedValue.longitude
        },
        pitch,
        zoom,
        heading: 0
      }, { duration: 1000 })
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: c.surface }}>
      <StatusBar barStyle='dark-content' />
      <View style={{ paddingTop: inset.top }}>
        <AppBar
          title={t(id ? 'editAddress' : 'addAddress')}
          onBack={goBack}
          backLabel={t('dsBack')}
          actions={<IconButton icon='pin' variant='ghost' label={t('useCurrentLocation')} onPress={() => setCurrentLocation(false)} />}
        />
      </View>
      {!mapsAvailable() ? (
        <MapFallback message={t('mapUnavailable')} />
      ) : (
      <View style={{ flex: 1 }}>
        <MapView
          ref={mapRef}
          provider={PROVIDER_GOOGLE}
          style={{ flex: 1 }}
          initialRegion={{
            latitude: initialLocation.latitude,
            longitude: initialLocation.longitude,
            latitudeDelta: LATITUDE_DELTA,
            longitudeDelta: LONGITUDE_DELTA
          }}
          customMapStyle={scheme === 'dark' ? darkMapStyle : customMapStyle}
          onRegionChangeComplete={onRegionChangeComplete}
          showsBuildings={true}
          showsIndoors={true}
          showsCompass={true}
          pitchEnabled={true}
          rotateEnabled={true}
          toolbarEnabled={true}
          moveOnMarkerPress={false}
          showsPointsOfInterest={true}
          zoomEnabled={true}
          scrollEnabled={true}
          zoomControlEnabled={true}
          // The sheet overlaps the map by space[6]; keep the controls and logo above it.
          mapPadding={{ top: 0, right: 0, bottom: space[6], left: 0 }}
          zoomTapEnabled={true}
          maxZoomLevel={22}
          minZoomLevel={1}
          mapType='standard'
          onMapReady={() => setMapReady(true)}
        />
        <View style={ds.pin} pointerEvents='none'>
          <Icon name='pin' size={40} color={c.blue} />
        </View>
        <View style={ds.tilt}>
          <Button variant='quiet' size='sm' label='3D' onPress={() => tilt(45, 18)} />
          <Button variant='quiet' size='sm' label='2D' onPress={() => tilt(0, 17)} />
        </View>
      </View>
      )}

      <View style={[ds.sheet, shadow.float, { backgroundColor: c.surfaceRaised, paddingBottom: Math.max(inset.bottom, space[4]) }]}>
        <SheetRibbon />
        <DText variant='h2'>{t(id ? 'editAddress' : 'addAddress')}</DText>
        <CityModal
          setCityModalVisible={setCityModalVisible}
          selectedValue={selectedValue.city}
          cityModalVisible={cityModalVisible}
          onSelect={onSelectCity}
          t={t}
        />
        <Press
          accessibilityRole='button'
          onPress={() => setSearchModalVisible(true)}
          style={[ds.field, { backgroundColor: c.surface, borderColor: c.line }]}
        >
          <Icon name='search' size={20} color={c.inkMuted} />
          <DText variant='body' color={selectedValue.address ? 'ink' : 'inkMuted'} numberOfLines={2} style={{ flex: 1 }}>
            {selectedValue.address || t('address')}
          </DText>
        </Press>
        <Button
          variant='primary'
          size='lg'
          block
          label={t('saveBtn')}
          onPress={onSelectLocation}
        />
        <SearchModal
          visible={searchModalVisible}
          onClose={() => setSearchModalVisible(false)}
          onSubmit={(description, coords) => {
            setSearchModalVisible(false)
            setCoordinates({
              latitude: coords.lat,
              longitude: coords.lng
            }, false) // Don't tilt when searching
          }}
        />
      </View>
    </View>
  )
}

const CityModal = React.memo(
  function CityModal({
    setCityModalVisible,
    selectedValue,
    cityModalVisible,
    onSelect,
    t
  }) {
    const { c } = useDastras()
    return (
      <View>
        <Press
          accessibilityRole='button'
          style={[ds.field, { backgroundColor: c.surface, borderColor: c.line }]}
          onPress={() => setCityModalVisible(true)}
        >
          <Icon name='pin' size={20} color={c.blue} />
          <DText variant='bodyStrong' color={selectedValue ? 'ink' : 'inkMuted'} style={{ flex: 1 }}>
            {selectedValue || t('selectCity')}
          </DText>
          <Icon name='chevron-down' size={18} color={c.inkMuted} />
        </Press>
        <ModalDropdown
          visible={cityModalVisible}
          onItemPress={onSelect}
          onClose={() => setCityModalVisible(false)}
        />
      </View>
    )
  },
  (prevprops, nextprops) => {
    return (
      prevprops?.cityModalVisible === nextprops?.cityModalVisible &&
      prevprops?.selectedValue === nextprops?.selectedValue
    )
  }
)

const ds = StyleSheet.create({
  pin: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', paddingBottom: 40 + space[6] },
  tilt: { position: 'absolute', top: space[3], left: space[3], gap: space[2] },
  sheet: { marginTop: -space[6], borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: space[5], paddingTop: space[6], gap: space[3] },
  field: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: space[2], borderWidth: 1, borderRadius: radius.md, paddingHorizontal: space[3], paddingVertical: space[2] }
})
