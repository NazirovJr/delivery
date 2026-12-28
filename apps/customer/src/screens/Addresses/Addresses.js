import React, { useContext, useEffect, useLayoutEffect, useState } from 'react'
import { View, FlatList, StatusBar, Platform, StyleSheet } from 'react-native'
import { NetworkStatus, useMutation } from '@apollo/client'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import gql from 'graphql-tag'

import { deleteAddress, selectAddress } from '../../apollo/mutations'
import UserContext from '../../context/User'
import { LocationContext } from '../../context/Location'
import { useFocusEffect } from '@react-navigation/native'
import analytics from '../../utils/analytics'
import { FlashMessage } from '../../ui/FlashMessage/FlashMessage'
import { useTranslation } from 'react-i18next'
import DeleteEditModal from '../../components/DeleteEditModal/DeleteEditModal'
import { AppBar, Button, DText, OptionRow, PhotoSlot, space, useDastras } from '../../ui/dastras'

import useNetworkStatus from '../../utils/useNetworkStatus'
import ErrorView from '../../components/ErrorView/ErrorView'
import { errorText } from '../../utils/errorText'
import { addressSummary, editParams } from '../../utils/address'
import { checkLocationInCities } from '../../utils/locationUtil'
import { logger } from '@dastras/core'

const DELETE_ADDRESS = gql`
  ${deleteAddress}
`
const SELECT_ADDRESS = gql`
  ${selectAddress}
`

// Saved addresses, both from the profile and as the picker (`pick`): a tap means "deliver here".
function Addresses({ navigation }) {
  const { t } = useTranslation()
  const Analytics = analytics()
  const { profile, refetchProfile, networkStatus } = useContext(UserContext)
  const { location, setLocation, cities } = useContext(LocationContext)
  const { c, scheme } = useDastras()
  const insets = useSafeAreaInsets()
  const [toDelete, setToDelete] = useState(null)
  const [select] = useMutation(SELECT_ADDRESS, { onError: (error) => logger.error('Addresses: select failed', error) })
  const [remove, { loading: deleting }] = useMutation(DELETE_ADDRESS, {
    onCompleted: () => {
      // The deleted address must not stay the saved delivery place
      if (location?._id === toDelete?._id) setLocation({ ...location, _id: undefined })
      setToDelete(null)
      FlashMessage({ message: t('addressDeletedMessage') })
    },
    onError: (error) => {
      setToDelete(null)
      FlashMessage({ message: errorText(error, t) })
    }
  })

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

  const edit = (address, askLandmark) => navigation.navigate('AddNewAddress', { ...editParams(address), askLandmark })

  const deliverTo = (address) => {
    // Without the words the courier cannot find the door: ask for them first
    if (!address.details?.trim() && !address.voiceUrl) return edit(address, true)
    const { id, ...place } = editParams(address)
    if (cities.length && !checkLocationInCities(place, cities)) return FlashMessage({ message: t('dsNoDelivery') })
    setLocation({ _id: id, ...place })
    select({ variables: { id } })
    navigation.goBack()
  }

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

  const { isConnected: connect } = useNetworkStatus()
  // Offline, the addresses already loaded can still be chosen
  if (!connect && !profile) return <ErrorView refetchFunctions={[refetchProfile]} />

  return (
    <View style={{ flex: 1, backgroundColor: c.surface, paddingTop: insets.top }}>
      <AppBar title={t('savedAddresses')} onBack={() => navigation.goBack()} backLabel={t('dsBack')} />
      <FlatList
        onRefresh={refetchProfile}
        refreshing={networkStatus === NetworkStatus.refetch}
        data={profile?.addresses?.slice().reverse()}
        ListEmptyComponent={emptyView}
        keyExtractor={(item) => item._id}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={ds.list}
        renderItem={({ item: address }) => (
          <View style={ds.item}>
            <OptionRow
              icon='pin'
              title={t(address.label)}
              sub={[addressSummary(address), !address.details?.trim() && address.voiceUrl && t('voiceSaid')].filter(Boolean).join('\n')}
              checked={address._id === location?._id}
              onPress={() => deliverTo(address)}
            />
            <View style={ds.actions}>
              <Button variant='quiet' icon='edit' label={t('edit')} onPress={() => edit(address)} style={ds.action} />
              <Button variant='ghost' label={t('delete')} onPress={() => setToDelete(address)} style={ds.action} />
            </View>
          </View>
        )}
      />
      <View style={[ds.footer, { backgroundColor: c.surface, paddingBottom: Math.max(insets.bottom, space[3]) }]}>
        <Button variant='primary' size='lg' block icon='plus' label={t('addAddress')} onPress={() => navigation.navigate('AddNewAddress')} />
      </View>

      <DeleteEditModal address={toDelete} loading={deleting} onClose={() => setToDelete(null)} onDelete={() => remove({ variables: { id: toDelete._id } })} />
    </View>
  )
}

const ds = StyleSheet.create({
  list: { padding: space[4], gap: space[4], flexGrow: 1 },
  item: { gap: space[2] },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  action: { flexGrow: 1 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space[3], paddingHorizontal: space[4] },
  footer: { paddingHorizontal: space[4], paddingTop: space[3] }
})

export default Addresses
