import React, { useContext, useEffect, useLayoutEffect, useState } from 'react'
import { View, FlatList, StyleSheet } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useMutation } from '@apollo/client'
import gql from 'graphql-tag'
import UserContext from '../../context/User'
import { selectAddress } from '../../apollo/mutations'
import { LocationContext } from '../../context/Location'
import analytics from '../../utils/analytics'
import { useTranslation } from 'react-i18next'
import { ScreenHeader } from '../../ui/designSystem'
import { Button, IconButton, OptionRow, space, useDastras } from '../../ui/dastras'

import useNetworkStatus from '../../utils/useNetworkStatus'
import ErrorView from '../../components/ErrorView/ErrorView'
import { logger } from '@dastras/core'

const SELECT_ADDRESS = gql`
  ${selectAddress}
`

function CartAddresses(props) {
  const Analytics = analytics()
  const { t } = useTranslation()
  const { location, setLocation } = useContext(LocationContext)
  const { profile } = useContext(UserContext)
  const { c, shadow } = useDastras()
  const insets = useSafeAreaInsets()
  const [mutate] = useMutation(SELECT_ADDRESS, { onError })
  const [tempSelectedAddress, setTempSelectedAddress] = useState(null)

  useLayoutEffect(() => {
    props.navigation.setOptions({
      headerShown: false
    })
  }, [props.navigation])
  useEffect(() => {
    async function Track() {
      await Analytics.track(Analytics.events.NAVIGATE_TO_CARTADDRESS)
    }
    Track()
  }, [])

  useEffect(() => {
    if (profile?.addresses) {
      // Find the last saved address
      const lastSavedAddress = profile?.addresses?.slice().reverse().find(address => address.selected)
      if (lastSavedAddress) {
        setTempSelectedAddress(lastSavedAddress)
        setLocation({
          _id: lastSavedAddress._id,
          label: lastSavedAddress.label,
          latitude: Number(lastSavedAddress.location.coordinates[1]),
          longitude: Number(lastSavedAddress.location.coordinates[0]),
          deliveryAddress: lastSavedAddress.deliveryAddress,
          details: lastSavedAddress.details
        })
      }
    }
  }, [profile, setLocation])

  function onError(error) {
    logger.error('CartAddress: request failed', error)
  }

  const onSelectAddress = address => {
    setTempSelectedAddress(address)
  }

  const { isConnected: connect } = useNetworkStatus()
  if (!connect) return <ErrorView refetchFunctions={[]} />

  const addAddress = () => {
    props.navigation.navigate('AddNewAddress', {
      longitude: +location.longitude,
      latitude: +location.latitude,
      prevScreen: 'CartAddress'
    })
  }

  const confirmAddress = () => {
    if (!tempSelectedAddress) return

    setLocation({
      _id: tempSelectedAddress._id,
      label: tempSelectedAddress.label,
      latitude: Number(tempSelectedAddress.location.coordinates[1]),
      longitude: Number(tempSelectedAddress.location.coordinates[0]),
      deliveryAddress: tempSelectedAddress.deliveryAddress,
      details: tempSelectedAddress.details
    })
    mutate({ variables: { id: tempSelectedAddress._id } })
    if (props.route?.params?.returnTo) {
      props.navigation.goBack()
      return
    }
    // pop: back to the open checkout with everything entered in it, not a second empty one
    props.navigation.navigate({
      name: 'Checkout',
      params: { longitude: +location.longitude, latitude: +location.latitude, prevScreen: 'CartAddress' },
      merge: true,
      pop: true
    })
  }

  const editAddress = (address) => {
    const [longitude, latitude] = address.location.coordinates
    props.navigation.navigate('AddNewAddress', {
      id: address._id,
      deliveryAddress: address.deliveryAddress,
      details: address.details,
      longitude: +longitude,
      latitude: +latitude,
      prevScreen: 'CartAddress'
    })
  }

  return (
    <View style={{ flex: 1, backgroundColor: c.surface }}>
      <ScreenHeader title={t('cartAddresses')} />
      <FlatList
        data={profile?.addresses?.slice().reverse()}
        keyExtractor={(item) => item._id}
        contentContainerStyle={ds.list}
        showsVerticalScrollIndicator={false}
        renderItem={({ item: address }) => {
          const isSelected = address._id === (tempSelectedAddress ? tempSelectedAddress._id : location._id)
          return (
            <View style={ds.row}>
              <View style={{ flex: 1 }}>
                <OptionRow
                  icon='pin'
                  title={t(address.label)}
                  sub={address.deliveryAddress}
                  checked={isSelected}
                  onPress={() => onSelectAddress(address)}
                />
              </View>
              <IconButton icon='edit' variant='ghost' label={t('edit')} onPress={() => editAddress(address)} />
            </View>
          )
        }}
      />
      <View style={[ds.footer, { backgroundColor: c.surfaceRaised, paddingBottom: Math.max(insets.bottom, space[3]) }, shadow.float]}>
        <Button variant='quiet' size='lg' icon='plus' label={t('addAddress')} onPress={addAddress} style={{ flex: 1 }} />
        <Button variant='primary' size='lg' label={t('Done')} onPress={confirmAddress} disabled={!tempSelectedAddress} style={{ flex: 1 }} />
      </View>
    </View>
  )
}

const ds = StyleSheet.create({
  list: { padding: space[4], gap: space[3] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  footer: { flexDirection: 'row', gap: space[3], paddingHorizontal: space[4], paddingTop: space[3] }
})

export default CartAddresses
