import { useContext, useState } from 'react'
import { Linking } from 'react-native'
import * as Location from 'expo-location'
import { useTranslation } from 'react-i18next'
import { logger } from '@dastras/core'
import { LocationContext } from '../../context/Location'
import { FlashMessage } from '../FlashMessage/FlashMessage'
import { checkLocationInCities } from '../../utils/locationUtil'
import useGeocoding from './useGeocoding'
import useLocation from './useLocation'

// Asks for the permission; on denial says how to turn it on
export const requestLocationOrExplain = async (t) => {
  const { granted } = await Location.requestForegroundPermissionsAsync()
  if (!granted) {
    FlashMessage({ message: t('locationPermissionMessage'), duration: 4000, onPress: () => Linking.openSettings() })
  }
  return granted
}

// "Current location" button of the address sheet
export default function useSetCurrentLocation(onSet) {
  const { t } = useTranslation()
  const [busy, setBusy] = useState(false)
  const { cities, setLocation } = useContext(LocationContext)
  const { getCurrentLocation } = useLocation()
  const { getAddress } = useGeocoding()

  const setCurrentLocation = async () => {
    setBusy(true)
    try {
      if (!(await requestLocationOrExplain(t))) return
      const { coords, error } = await getCurrentLocation({ preferStored: false })
      if (error || !coords?.latitude || !coords?.longitude) {
        FlashMessage({ message: t('unableToGetLocation') })
        return
      }
      const zone = checkLocationInCities(coords, cities)
      if (cities.length && !zone) {
        FlashMessage({ message: t('dsNoDelivery'), duration: 4000 })
        return
      }
      let address = zone?.name || t('errandPickTitle')
      try {
        address = (await getAddress(coords.latitude, coords.longitude)).formattedAddress
      } catch {
        // already logged by getAddress; the fallback label stays
      }
      onSet()
      setLocation({
        label: 'currentLocation',
        latitude: coords.latitude,
        longitude: coords.longitude,
        deliveryAddress: address.length > 21 ? address.substring(0, 21) + '...' : address
      })
    } catch (error) {
      logger.error('Error setting current location', error)
      FlashMessage({ message: t('unableToGetLocation') })
    } finally {
      setBusy(false)
    }
  }

  return { busy, setCurrentLocation }
}
