import React, { useContext, useLayoutEffect, useRef, useState } from 'react'
import { View, TextInput, Platform, KeyboardAvoidingView, ScrollView, StatusBar, StyleSheet, Alert } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { LocationContext } from '../../context/Location'
import { useTranslation } from 'react-i18next'
import { useNavigation } from '@react-navigation/native'
import { createAddress, editAddress } from '../../apollo/mutations'
import gql from 'graphql-tag'
import { useMutation } from '@apollo/client'
import { FlashMessage } from '../../ui/FlashMessage/FlashMessage'
import { errorText } from '../../utils/errorText'
import { AppBar, Button, Card, Chip, DText, Icon, radius, space, useDastras } from '../../ui/dastras'

const CREATE_ADDRESS = gql`
  ${createAddress}
`
const EDIT_ADDRESS = gql`
  ${editAddress}
`

const LANDMARK_MAX = 200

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
  const [selectedLabel, setSelectedLabel] = useState(LABELS.some(({ key }) => key === locationData.label) ? locationData.label : 'House')
  const [addressText, setAddressText] = useState(locationData.deliveryAddress || '')
  const [landmark, setLandmark] = useState(locationData.details || '')
  const [landmarkAsked, setLandmarkAsked] = useState(!!locationData.askLandmark)
  const landmarkRef = useRef(null)
  const landmarkError = landmarkAsked && !landmark.trim()
  const inset = useSafeAreaInsets()

  const [mutate, { loading }] = useMutation(locationData?.id ? EDIT_ADDRESS : CREATE_ADDRESS, {
    onCompleted,
    onError
  })
  function onCompleted({ createAddress, editAddress }) {
    FlashMessage({
      message: t('addressUpdated')
    })

    const saved = (createAddress || editAddress)?.addresses || []
    const address = saved.find(a => locationData.id && a._id === locationData.id) || saved.find(a => a.selected)
    // Checkout sends the selected location as the order address, so it must carry the text and landmark just saved
    setLocation({
      _id: address?._id,
      label: selectedLabel,
      deliveryAddress: addressText.trim(),
      details: landmark.trim(),
      latitude: locationData.latitude,
      longitude: locationData.longitude,
      city: locationData.city
    })
    // pop: back to the open form with everything typed in it, not a second empty copy
    navigation.navigate({ name: locationData.prevScreen || 'Main', merge: true, pop: true })
  }

  function onError(error) {
    FlashMessage({
      message: errorText(error, t)
    })
  }

  useLayoutEffect(() => {
    props?.navigation.setOptions({ headerShown: false })
  }, [props?.navigation])

  const onSelectLocation = () => {
    if (!addressText.trim()) {
      Alert.alert(t('addressRequired'))
      return
    }

    if (!landmark.trim()) {
      setLandmarkAsked(true)
      landmarkRef.current?.focus()
      return
    }

    const addressInput = {
      longitude: `${locationData.longitude}`,
      latitude: `${locationData.latitude}`,
      deliveryAddress: addressText.trim(),
      details: landmark.trim(),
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
          <DText variant='bodyStrong' style={{ flex: 1 }}>{locationData.city || t('location')}</DText>
        </Card>
        <View style={{ gap: space[2] }}>
          <DText variant='h3'>{t('address')}</DText>
          <View style={[ds.field, { backgroundColor: c.surfaceRaised, borderColor: c.line }]}>
            <TextInput
              style={[ds.input, { color: c.ink }]}
              placeholder={t('addressPlaceholder')}
              placeholderTextColor={c.inkMuted}
              value={addressText}
              onChangeText={setAddressText}
              maxLength={255}
              multiline
              accessibilityLabel={t('address')}
            />
          </View>
        </View>
        <View style={{ gap: space[2] }}>
          <DText variant='h3'>{t('landmarkTitle')}</DText>
          <View style={[ds.field, { backgroundColor: c.surfaceRaised, borderColor: landmarkError ? c.danger : c.line }]}>
            <TextInput
              ref={landmarkRef}
              autoFocus={!!locationData.askLandmark}
              style={[ds.input, ds.landmark, { color: c.ink }]}
              placeholder={t('landmarkPlaceholder')}
              placeholderTextColor={c.inkMuted}
              value={landmark}
              onChangeText={setLandmark}
              maxLength={LANDMARK_MAX}
              multiline
              accessibilityLabel={t('landmarkTitle')}
            />
          </View>
          {landmarkError && <DText variant='caption' style={{ color: c.danger }}>{t('landmarkRequired')}</DText>}
          <DText variant='caption' color='inkMuted' style={{ textAlign: 'right' }}>{landmark.length}/{LANDMARK_MAX}</DText>
        </View>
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
  field: { borderWidth: 1, borderRadius: radius.md, paddingHorizontal: space[3], paddingVertical: space[2] },
  input: { fontFamily: 'Onest-Medium', fontSize: 16, paddingVertical: 0, minHeight: 28 },
  landmark: { minHeight: 72, textAlignVertical: 'top' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  footer: { paddingHorizontal: space[4], paddingTop: space[3] }
})

export default SaveAddress
