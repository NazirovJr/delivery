import React, { useState, useEffect, useContext, useLayoutEffect } from 'react'
import { View, Platform, KeyboardAvoidingView, ScrollView, StatusBar, StyleSheet } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import gql from 'graphql-tag'
import { editAddress } from '../../apollo/mutations'
import * as Location from 'expo-location'
import { useMutation } from '@apollo/client'
import { FlashMessage } from '../../ui/FlashMessage/FlashMessage'
import { LocationContext } from '../../context/Location'
import SearchModal from '../../components/Address/SearchModal'
import AddressForm, { ADDRESS_LABELS } from '../../components/Address/AddressForm'
import Analytics from '../../utils/analytics'
import navigationService from '../../routes/navigationService'
import { useTranslation } from 'react-i18next'
import { AppBar, Button, space, useDastras } from '../../ui/dastras'

import useNetworkStatus from '../../utils/useNetworkStatus'
import ErrorView from '../../components/ErrorView/ErrorView'
import { logger } from '@dastras/core'

const EDIT_ADDRESS = gql`
  ${editAddress}
`

const LATITUDE_DELTA = 0.0022
const LONGITUDE_DELTA = 0.0021

function EditAddress(props) {
  const analytics = Analytics()

  const { t } = useTranslation()
  const { c, shadow } = useDastras()
  const { location, setLocation } = useContext(LocationContext)
  const [_id] = useState(props?.route.params._id ?? null)
  const [selectedLabel, setSelectedLabel] = useState(
    props?.route.params.label ?? ADDRESS_LABELS[0].value
  )
  const [region, setRegion] = useState({
    latitude: props?.route.params.location
      ? parseFloat(props?.route.params.location.coordinates[1] ?? null)
      : props?.route.params.regionChange.latitude,
    latitudeDelta: LATITUDE_DELTA,
    longitude: props?.route.params.location
      ? parseFloat(props?.route.params.location.coordinates[0] ?? '')
      : props?.route.params.regionChange.longitude,
    longitudeDelta: LONGITUDE_DELTA
  })
  const [deliveryAddress, setDeliveryAddress] = useState(
    props?.route.params.deliveryAddress ?? ''
  )
  const [deliveryDetails, setDeliveryDetails] = useState(
    props?.route.params.details ?? ''
  )
  const [deliveryAddressError, setDeliveryAddressError] = useState('')
  const [deliveryDetailsError, setDeliveryDetailsError] = useState('')
  const [modalVisible, setModalVisible] = useState(false)
  const regionObj = props?.route.params.regionChange ?? null

  const [mutate, { loading }] = useMutation(EDIT_ADDRESS, {
    onCompleted,
    onError
  })
  const inset = useSafeAreaInsets()

  useLayoutEffect(() => {
    props?.navigation.setOptions({ headerShown: false })
  }, [props?.navigation])
  useEffect(() => {
    if (regionObj !== null) regionChange(regionObj)
  }, [regionObj])
  useEffect(() => {
    async function Track() {
      await analytics.track(analytics.events.NAVIGATE_TO_EDITADDRESS)
    }
    Track()
  }, [])
  function regionChange(region) {
    Location.reverseGeocodeAsync({ ...region })
      .then(data => {
        if (data.length) {
          const location = data[0]
          const deliveryAddress = Object.keys(location)
            .map(key => location[key])
            .join(' ')
          setDeliveryAddress(deliveryAddress)
        }
      })
      .catch(error => {
        logger.error('EditAddress: request failed', error)
      })
    setRegion(region)
  }

  function onCompleted({ editAddress }) {
    if (location._id === editAddress._id) {
      setLocation({
        ...editAddress,
        latitude: parseFloat(editAddress.latitude),
        longitude: parseFloat(editAddress.longitude)
      })
    }
    FlashMessage({
      message: t('addressUpdated')
    })
    // show message here
    props?.navigation.goBack()
  }

  function onError(error) {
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
            _id,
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
        <AppBar title={t('editAddress')} onBack={() => navigationService.goBack()} backLabel={t('dsBack')} />
      </View>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }} enabled={!modalVisible}>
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
  content: { padding: space[4] },
  footer: { paddingHorizontal: space[4], paddingTop: space[3] }
})

export default EditAddress
