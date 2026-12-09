import React, { useState, useEffect, useContext, useLayoutEffect } from 'react'
import { View, Platform, KeyboardAvoidingView, ScrollView, StatusBar, StyleSheet } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import MapView, { PROVIDER_DEFAULT } from 'react-native-maps'
import * as Location from 'expo-location'
import gql from 'graphql-tag'
import { createAddress } from '../../apollo/mutations'
import { useMutation } from '@apollo/client'
import { FlashMessage } from '../../ui/FlashMessage/FlashMessage'
import { LocationContext } from '../../context/Location'
import { mapStyle } from '../../utils/mapStyle'
import SearchModal from '../../components/Address/SearchModal'
import AddressForm, { ADDRESS_LABELS } from '../../components/Address/AddressForm'
import analytics from '../../utils/analytics'
import navigationService from '../../routes/navigationService'
import { useTranslation } from 'react-i18next'
import { AppBar, Button, Icon, space, useDastras } from '../../ui/dastras'

import useNetworkStatus from '../../utils/useNetworkStatus'
import ErrorView from '../../components/ErrorView/ErrorView'
import { logger, mapsAvailable } from '@dastras/core'

const CREATE_ADDRESS = gql`
  ${createAddress}
`

const LATITUDE = 33.7001019
const LONGITUDE = 72.9735978
const LATITUDE_DELTA = 0.0022
const LONGITUDE_DELTA = 0.0021

function NewAddress(props) {
  const Analytics = analytics()

  const { t } = useTranslation()
  const { c, shadow } = useDastras()
  const inset = useSafeAreaInsets()
  const [modalVisible, setModalVisible] = useState(false)
  const location = props?.route.params ? props?.route.params.location : null
  const { setLocation } = useContext(LocationContext)
  const [deliveryAddress, setDeliveryAddress] = useState('')
  const [deliveryDetails, setDeliveryDetails] = useState('')
  const [deliveryAddressError, setDeliveryAddressError] = useState('')
  const [deliveryDetailsError, setDeliveryDetailsError] = useState('')
  const [selectedLabel, setSelectedLabel] = useState(ADDRESS_LABELS[0].value)
  const [region, setRegion] = useState({
    latitude: location ? location.latitude : LATITUDE,
    latitudeDelta: LATITUDE_DELTA,
    longitude: location ? location.longitude : LONGITUDE,
    longitudeDelta: LONGITUDE_DELTA
  })

  const regionObj = props?.route.params ? props?.route.params.regionChange : null
  useEffect(() => {
    async function Track() {
      await Analytics.track(Analytics.events.NAVIGATE_TO_NEWADDRESS)
    }
    Track()
  }, [])
  useLayoutEffect(() => {
    props?.navigation.setOptions({ headerShown: false })
  }, [props?.navigation])

  useEffect(() => {
    if (!regionObj) return regionChange(region)
    regionChange(regionObj)
  }, [regionObj])

  const [mutate, { loading }] = useMutation(CREATE_ADDRESS, {
    onCompleted,
    onError
  })

  function regionChange(region) {
    Location.reverseGeocodeAsync({
      latitude: region.latitude,
      longitude: region.longitude
    })
      .then((data) => {
        if (data.length) {
          const location = data[0]
          const deliveryAddress = Object.keys(location)
            .map((key) => location[key])
            .join(' ')
          setDeliveryAddress(deliveryAddress)
          setRegion(region)
        } else logger.debug('location not recognized')
      })
      .catch((error) => {
        logger.error('Error : regionChange', error)
      })
  }

  function onCompleted(data) {
    FlashMessage({
      message: t('addressUpdated')
    })
    const address = data.createAddress.addresses.find((a) => a.selected)
    const cartAddress = props?.route.params?.backScreen || null
    setLocation({
      ...address,
      latitude: parseFloat(address.location.coordinates[1]),
      longitude: parseFloat(address.location.coordinates[0])
    })
    if (cartAddress === 'Cart') {
      props?.navigation.navigate('Cart')
    } else props?.navigation.goBack()
  }

  function onError(error) {
    logger.error('NewAddress: request failed', error)
    FlashMessage({
      message: `${t('errorOccured')} ${error}`
    })
  }

  const onOpen = () => {
    setModalVisible(true)
  }
  const onClose = () => {
    setModalVisible(false)
  }

  const onSubmit = (deliveryAddressGeo, coordinates) => {
    setDeliveryAddress(deliveryAddressGeo)
    setRegion({
      ...region,
      longitude: coordinates.lng,
      latitude: coordinates.lat
    })
    setModalVisible(false)
  }

  const { isConnected: connect } = useNetworkStatus()
  if (!connect) return <ErrorView refetchFunctions={[]} />
  const onSave = () => {
    const deliveryAddressError = !deliveryAddress.trim().length ? t('DeliveryAddressIsRequired') : null
    const deliveryDetailsError = !deliveryDetails.trim().length ? t('DeliveryAddressIsRequired') : null

    setDeliveryAddressError(deliveryAddressError)
    setDeliveryDetailsError(deliveryDetailsError)

    if (deliveryAddressError === null && deliveryDetailsError === null) {
      mutate({
        variables: {
          addressInput: {
            latitude: `${region.latitude}`,
            longitude: `${region.longitude}`,
            deliveryAddress: deliveryAddress.trim(),
            details: deliveryDetails.trim(),
            label: selectedLabel
          }
        }
      })
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: c.surface }}>
      <StatusBar barStyle='dark-content' />
      <View style={{ paddingTop: inset.top }}>
        <AppBar title={t('addAddress')} onBack={() => navigationService.goBack()} backLabel={t('dsBack')} />
      </View>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }} enabled={!modalVisible}>
        {mapsAvailable() && <View style={ds.map}>
          <MapView
            style={{ flex: 1 }}
            scrollEnabled={false}
            zoomEnabled={false}
            zoomControlEnabled={false}
            rotateEnabled={false}
            cacheEnabled={true}
            showsUserLocation={false}
            customMapStyle={mapStyle}
            initialRegion={{
              latitude: LATITUDE,
              latitudeDelta: LATITUDE_DELTA,
              longitude: LONGITUDE,
              longitudeDelta: LONGITUDE_DELTA
            }}
            region={region}
            provider={PROVIDER_DEFAULT}
            onPress={() => {
              props?.navigation.navigate('FullMap', {
                latitude: region.latitude,
                longitude: region.longitude,
                currentScreen: 'NewAddress'
              })
            }}
          />
          <View style={ds.pin} pointerEvents='none'>
            <Icon name='pin' size={40} color={c.blue} />
          </View>
        </View>}
        <ScrollView contentContainerStyle={ds.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps='handled'>
          <AddressForm
            address={deliveryAddress}
            addressError={deliveryAddressError}
            onChangeAddress={setDeliveryAddress}
            onBlurAddress={() => setDeliveryAddressError(!deliveryAddress.trim().length ? t('DeliveryAddressIsRequired') : null)}
            onOpenSearch={onOpen}
            details={deliveryDetails}
            detailsError={deliveryDetailsError}
            onChangeDetails={setDeliveryDetails}
            onBlurDetails={() => setDeliveryDetailsError(!deliveryDetails.trim().length ? t('DeliveryAddressIsRequired') : null)}
            label={selectedLabel}
            onChangeLabel={setSelectedLabel}
          />
        </ScrollView>
        <View style={[ds.footer, { backgroundColor: c.surfaceRaised, paddingBottom: Math.max(inset.bottom, space[3]) }, shadow.float]}>
          <Button variant='primary' size='lg' block label={t('saveContBtn')} loading={loading} disabled={loading} onPress={onSave} />
        </View>
      </KeyboardAvoidingView>

      {modalVisible ? <SearchModal visible={modalVisible} onClose={onClose} onSubmit={onSubmit} /> : null}
    </View>
  )
}

const ds = StyleSheet.create({
  map: { height: '32%' },
  pin: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', paddingBottom: 40 },
  content: { padding: space[4] },
  footer: { paddingHorizontal: space[4], paddingTop: space[3] }
})

export default NewAddress
