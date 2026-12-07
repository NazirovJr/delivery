import React, { useContext, useLayoutEffect, useState } from 'react'
import { View, Platform, KeyboardAvoidingView, ScrollView, StatusBar, StyleSheet, Alert } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { LocationContext } from '../../context/Location'
import { useTranslation } from 'react-i18next'
import { useNavigation } from '@react-navigation/native'
import { createAddress, editAddress } from '../../apollo/mutations'
import gql from 'graphql-tag'
import { useMutation } from '@apollo/client'
import { FlashMessage } from '../../ui/FlashMessage/FlashMessage'
import { AppBar, Button, Card, Chip, DText, Icon, radius, space, useDastras } from '../../ui/dastras'

const CREATE_ADDRESS = gql`
  ${createAddress}
`
const EDIT_ADDRESS = gql`
  ${editAddress}
`

const LABELS = [
  { key: 'Apartment', icon: 'home' },
  { key: 'House', icon: 'home' },
  { key: 'Office', icon: 'bag' },
  { key: 'Other', icon: 'pin' }
]

function SaveAddress(props) {
  const navigation = useNavigation()
  const { t } = useTranslation()
  const { locationData } = props?.route.params
  const { setLocation } = useContext(LocationContext)
  const { c, shadow } = useDastras()
  const [selectedLabel, setSelectedLabel] = useState('')
  const inset = useSafeAreaInsets()

  const [mutate, { loading }] = useMutation(locationData?.id ? EDIT_ADDRESS : CREATE_ADDRESS, {
    onCompleted,
    onError
  })
  function onCompleted({ createAddress, editAddress }) {
    FlashMessage({
      message: t('addressUpdated')
    })

    const address = (createAddress || editAddress)?.addresses.find(a => a.selected) ||
      setLocation({
        _id: address._id,
        label: selectedLabel,
        deliveryAddress: locationData.deliveryAddress,
        latitude: locationData.latitude,
        longitude: locationData.longitude,
        city: locationData.city
      })
    if (locationData.prevScreen) {
      navigation.navigate(locationData.prevScreen)
    } else {
      navigation.navigate('Main')
    }
  }

  function onError(error) {
    FlashMessage({
      message: `${t('errorOccured')} ${error.message}`
    })
  }

  useLayoutEffect(() => {
    props?.navigation.setOptions({ headerShown: false })
  }, [props?.navigation])

  const onSelectLocation = () => {
    if (!selectedLabel) {
      Alert.alert('Alert', t('alertLocation'))
      return
    }

    const addressInput = {
      longitude: `${locationData.longitude}`,
      latitude: `${locationData.latitude}`,
      deliveryAddress: locationData.deliveryAddress,
      details: locationData.deliveryAddress,
      label: selectedLabel
    }
    if (locationData.id) {
      addressInput._id = locationData.id
    }

    mutate({ variables: { addressInput } })
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: c.surface }}>
      <StatusBar barStyle='dark-content' />
      <View style={{ paddingTop: inset.top }}>
        <AppBar title={t('saveAddress')} onBack={() => navigation.goBack()} backLabel={t('dsBack')} />
      </View>
      <ScrollView contentContainerStyle={ds.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps='handled'>
        <Card style={ds.addressCard}>
          <View style={[ds.pinWrap, { backgroundColor: c.blueSoft }]}>
            <Icon name='pin' size={22} color={c.blue} />
          </View>
          <View style={{ flex: 1 }}>
            <DText variant='bodyStrong'>{locationData.city}</DText>
            <DText variant='body' color='inkMuted'>{locationData.deliveryAddress}</DText>
          </View>
        </Card>
        <View style={{ gap: space[1] }}>
          <DText variant='h3'>{t('locationType')}</DText>
          <DText variant='body' color='inkMuted'>{t('locationTypeDetails')}</DText>
        </View>
        <View style={ds.chips}>
          {LABELS.map(({ key, icon }) => (
            <Chip key={key} icon={icon} label={t(key)} selected={selectedLabel === key} onPress={() => setSelectedLabel(key)} />
          ))}
        </View>
      </ScrollView>
      <View style={[ds.footer, { backgroundColor: c.surfaceRaised, paddingBottom: Math.max(inset.bottom, space[3]) }, shadow.float]}>
        <Button variant='primary' size='lg' block label={t('saveAddress')} loading={loading} disabled={loading} onPress={onSelectLocation} />
      </View>
    </KeyboardAvoidingView>
  )
}

const ds = StyleSheet.create({
  content: { padding: space[4], gap: space[4] },
  addressCard: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  pinWrap: { width: 44, height: 44, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  footer: { paddingHorizontal: space[4], paddingTop: space[3] }
})

export default SaveAddress
