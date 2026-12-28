import React, { useContext, useEffect, useLayoutEffect, useState } from 'react'
import { View, FlatList, StatusBar, Platform, StyleSheet } from 'react-native'
import { NetworkStatus, useMutation } from '@apollo/client'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import gql from 'graphql-tag'

import { deleteAddress, deleteBulkAddresses } from '../../apollo/mutations'
import UserContext from '../../context/User'
import { useNavigation, useFocusEffect } from '@react-navigation/native'
import analytics from '../../utils/analytics'
import { FlashMessage } from '../../ui/FlashMessage/FlashMessage'
import { useTranslation } from 'react-i18next'
import DeleteEditModal from '../../components/DeleteEditModal/DeleteEditModal'
import { AppBar, Button, DText, IconButton, OptionRow, PhotoSlot, space, useDastras } from '../../ui/dastras'

import useNetworkStatus from '../../utils/useNetworkStatus'
import ErrorView from '../../components/ErrorView/ErrorView'
import { logger } from '@dastras/core'

const DELETE_ADDRESS = gql`
  ${deleteAddress}
`
const DELETE_BULK_ADDRESSES = gql`
  ${deleteBulkAddresses}
`

function Addresses() {
  const { t } = useTranslation()
  const Analytics = analytics()

  const navigation = useNavigation()
  const [mutate, { loading: loadingAddressMutation }] = useMutation(DELETE_ADDRESS, {
    onCompleted
  })
  const [mutateBulkDelete, { loading: loadingDeleteBulk }] = useMutation(DELETE_BULK_ADDRESSES, {
    onCompleted
  })
  const { profile, refetchProfile, networkStatus } = useContext(UserContext)
  const { c, scheme } = useDastras()
  const insets = useSafeAreaInsets()
  const [isEditMode, setIsEditMode] = useState(false)
  const [selectedAddresses, setSelectedAddresses] = useState([])
  const [deleteModalVisible, setDeleteModalVisible] = useState(false)
  const [selectedAddressId, setSelectedAddressId] = useState(null)
  const [deleteAllModalVisible, setdeleteAllModalVisible] = useState(false)

  function onCompleted() {
    setdeleteAllModalVisible(false)
    setDeleteModalVisible(false)
    FlashMessage({ message: t('addressDeletedMessage') })
  }

  useFocusEffect(() => {
    if (Platform.OS === 'android') {
      StatusBar.setBackgroundColor(c.surface)
    }
    StatusBar.setBarStyle(scheme === 'dark' ? 'light-content' : 'dark-content')
  })
  useEffect(() => {
    async function Track() {
      await Analytics.track(Analytics.events.NAVIGATE_TO_ADDRESS)
    }
    Track()
  }, [])

  useLayoutEffect(() => {
    navigation.setOptions({ headerShown: false })
  }, [navigation])

  function emptyView() {
    return (
      <View style={ds.empty}>
        <PhotoSlot icon='pin' tone='blue' ratio={1} style={{ width: 88 }} />
        <DText variant='h3'>{t('emptyHere')}</DText>
        <DText variant='body' color='inkMuted' style={{ textAlign: 'center' }}>
          {t('addressNotSaved')}
          {'\n'}
          {t('addNewAddress')}
        </DText>
      </View>
    )
  }

  const handleAddressSelection = (addressId) => {
    setSelectedAddresses((prevSelected) => {
      const updatedAddresses = prevSelected.includes(addressId) ? prevSelected?.filter((id) => id !== addressId) : [...prevSelected, addressId]
      return updatedAddresses
    })
  }

  const confirmBulkDelete = async() => {
    mutateBulkDelete({
      variables: { ids: selectedAddresses }
    })
    setSelectedAddresses([])
    setdeleteAllModalVisible(false)
  }

  const editMyAddress = (address) => {
    const [longitude, latitude] = address.location.coordinates
    setDeleteModalVisible(false)
    navigation.navigate('AddNewAddress', {
      id: address._id,
      label: address.label,
      deliveryAddress: address.deliveryAddress,
      details: address.details,
      longitude: +longitude, // Convert string to number
      latitude: +latitude,
      prevScreen: 'Addresses'
    })
  }

  const confirmSingleDelete = async() => {
    await mutate({ variables: { id: selectedAddressId._id } })
      .then((response) => {
      })
      .catch((error) => {
        logger.error('Mutation error', error)
      })
    setSelectedAddressId(null)
    setDeleteModalVisible(false)
  }

  const { isConnected: connect } = useNetworkStatus()
  if (!connect) return <ErrorView refetchFunctions={[refetchProfile]} />

  const hasAddresses = profile?.addresses?.length > 0
  const isDeleteDisabled = selectedAddresses.length < 1 || loadingAddressMutation

  return (
    <View style={{ flex: 1, backgroundColor: c.surface, paddingTop: insets.top }}>
      <AppBar
        title={t('savedAddresses')}
        onBack={isEditMode ? undefined : () => navigation.navigate('Main')}
        backLabel={t('dsBack')}
        leading={isEditMode
          ? <Button variant='ghost' size='sm' label={t('delete')} loading={loadingAddressMutation} disabled={isDeleteDisabled} onPress={() => setdeleteAllModalVisible(true)} />
          : undefined}
        actions={hasAddresses
          ? (
            <Button
              variant='ghost'
              size='sm'
              label={isEditMode ? t('cancel') : t('edit')}
              onPress={() => {
                setIsEditMode((prev) => !prev)
                setSelectedAddresses([])
              }}
            />
            )
          : undefined}
      />
      <FlatList
        onRefresh={refetchProfile}
        refreshing={networkStatus === NetworkStatus.refetch}
        data={profile?.addresses}
        ListEmptyComponent={emptyView}
        keyExtractor={(item) => item._id}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={ds.list}
        renderItem={({ item: address }) => (
          <View style={ds.row}>
            <View style={{ flex: 1 }}>
              <OptionRow
                icon='pin'
                title={t(address.label)}
                sub={address.deliveryAddress}
                multiple
                hideControl={!isEditMode}
                checked={isEditMode && selectedAddresses.includes(address._id)}
                onPress={isEditMode ? () => handleAddressSelection(address._id) : undefined}
              />
            </View>
            {!isEditMode
              ? (
                <IconButton
                  icon='edit'
                  variant='ghost'
                  label={t('edit')}
                  disabled={loadingAddressMutation || loadingDeleteBulk}
                  onPress={() => {
                    setSelectedAddressId(address)
                    setDeleteModalVisible(true)
                  }}
                />
                )
              : null}
          </View>
        )}
      />
      <View style={[ds.footer, { backgroundColor: c.surface, paddingBottom: Math.max(insets.bottom, space[3]) }]}>
        <Button
          variant='primary'
          size='lg'
          block
          icon='plus'
          label={t('addAddress')}
          onPress={() => navigation.navigate('SelectLocation', { prevScreen: 'Addresses' })}
        />
      </View>

      <DeleteEditModal modalVisible={deleteModalVisible} setModalVisible={setDeleteModalVisible} selectedAddress={selectedAddressId} loading={loadingAddressMutation} onDelete={confirmSingleDelete} onEdit={editMyAddress} editButton />

      <DeleteEditModal
        modalVisible={deleteAllModalVisible}
        setModalVisible={setdeleteAllModalVisible}
        loading={loadingDeleteBulk}
        onDelete={confirmBulkDelete}
        deleteAllButton
      />
    </View>
  )
}

const ds = StyleSheet.create({
  list: { padding: space[4], gap: space[3], flexGrow: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space[3], paddingHorizontal: space[4] },
  footer: { paddingHorizontal: space[4], paddingTop: space[3] }
})

export default Addresses
