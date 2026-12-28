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
import { Button, DText, OptionRow, radius, space, useDastras } from '../../ui/dastras'
import { FieldError } from './FieldError'

// «Куда»: the chosen address with its landmark, or where to collect the order
export const WhereSection = ({ isPickup, onTogglePickup, canPickup, location, restaurant, readyWhen, onChangeAddress, onAddLandmark, hasVoice, error }) => {
  const { t } = useTranslation()
  const { c } = useDastras()
  const address = location?.deliveryAddress === 'Current Location' ? t('currentLocation') : location?.deliveryAddress
  const landmark = location?.details?.trim() || (hasVoice && t('voiceSaid'))

  return (
    <View style={ds.block}>
      <DText variant='h3'>{t('dsWhere')}</DText>
      {isPickup
        ? <PickupPlace restaurant={restaurant} readyWhen={readyWhen} />
        : (
          <View style={[ds.card, { backgroundColor: c.surfaceRaised, borderColor: error ? c.danger : c.line }]}>
            <DText variant='h2'>{address || t('dsChooseAddress')}</DText>
            {!!address && (
              <>
                <DText variant='label' color='inkMuted'>{t('landmarkTitle')}</DText>
                {landmark
                  ? <DText variant='bodyStrong'>{landmark}</DText>
                  : <Button variant='quiet' size='sm' label={t('dsAddLandmark')} onPress={onAddLandmark} />}
              </>
            )}
            <Button variant='ghost' size='sm' label={t('dsChange')} onPress={onChangeAddress} />
          </View>
          )}
      <FieldError message={error} />
      {canPickup && <OptionRow icon='bag' title={t('dsPickupSelf')} multiple checked={isPickup} onPress={onTogglePickup} />}
    </View>
  )
}

const PickupPlace = ({ restaurant, readyWhen }) => {
  const call = storeCall({ restaurant })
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
  block: { gap: space[2] },
  card: { borderWidth: 1, borderRadius: radius.md, padding: space[4], gap: space[2] },
  map: { height: 130, borderRadius: radius.sm, overflow: 'hidden' }
})
