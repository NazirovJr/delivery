import React from 'react'
import { StyleSheet, View } from 'react-native'
import MapView, { Marker, PROVIDER_DEFAULT } from 'react-native-maps'
import { useTranslation } from 'react-i18next'
import { mapsAvailable } from '@dastras/core'
import RestaurantMarker from '../../assets/SVG/restaurant-marker'
import { customMapStyle } from '../../utils/customMapStyles'
import { callNumber } from '../../utils/callNumber'
import { storeCall } from '../../utils/storeCall'
import { linkToMapsApp } from '../../utils/links'
import { Button, DText, radius, space, useDastras } from '../../ui/dastras'

// Where to collect the order. `noCall`: the screen already has the call button.
export const PickupPlace = ({ restaurant, readyWhen, noCall }) => {
  const call = noCall ? null : storeCall({ restaurant })
  const { t } = useTranslation()
  const { c } = useDastras()
  const [longitude, latitude] = (restaurant?.location?.coordinates ?? []).map(Number)
  const hasPoint = Number.isFinite(latitude) && Number.isFinite(longitude) && !!(latitude || longitude)

  return (
    <View style={[ds.card, { backgroundColor: c.surfaceRaised, borderColor: c.line }]}>
      <DText variant='h2'>{restaurant?.name}</DText>
      {!!restaurant?.address && <DText variant='bodyStrong'>{restaurant.address}</DText>}
      {hasPoint && mapsAvailable() && (
        <View style={ds.map}>
          <MapView
            style={StyleSheet.absoluteFill}
            scrollEnabled={false}
            zoomEnabled={false}
            rotateEnabled={false}
            pitchEnabled={false}
            provider={PROVIDER_DEFAULT}
            customMapStyle={customMapStyle}
            initialRegion={{ latitude, longitude, latitudeDelta: 0.01, longitudeDelta: 0.01 }}
          >
            <Marker coordinate={{ latitude, longitude }} tracksViewChanges={false}>
              <RestaurantMarker />
            </Marker>
          </MapView>
        </View>
      )}
      {hasPoint && <Button variant='quiet' size='sm' label={t('dsOpenMap')} onPress={() => linkToMapsApp({ latitude, longitude }, restaurant.name)} />}
      {!!call && <Button variant='ghost' size='sm' label={`${t(call.labelKey)}: ${call.phone}`} onPress={() => callNumber(call.phone)} />}
      {!!readyWhen && <DText variant='bodyStrong'>{t('dsReadyWhen', { when: readyWhen })}</DText>}
    </View>
  )
}

const ds = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.md, padding: space[4], gap: space[2] },
  map: { height: 130, borderRadius: radius.sm, overflow: 'hidden' }
})
