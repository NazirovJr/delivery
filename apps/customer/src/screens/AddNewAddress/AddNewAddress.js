import React, { useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { View, TextInput, KeyboardAvoidingView, Keyboard, ScrollView, StatusBar, StyleSheet } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTranslation } from 'react-i18next'
import { StackActions } from '@react-navigation/native'
import { useMutation } from '@apollo/client'
import gql from 'graphql-tag'
import { logger, mapsAvailable } from '@dastras/core'
import { createAddress, editAddress, selectAddress } from '../../apollo/mutations'
import { LocationContext } from '../../context/Location'
import UserContext from '../../context/User'
import useGeocoding from '../../ui/hooks/useGeocoding'
import useLocation from '../../ui/hooks/useLocation'
import { FlashMessage } from '../../ui/FlashMessage/FlashMessage'
import analytics from '../../utils/analytics'
import { errorText } from '../../utils/errorText'
import { checkLocationInCities } from '../../utils/locationUtil'
import { addressLine, samePoint, savedAddressText, stepsAfterSave } from '../../utils/address'
import PinMap from '../../components/Address/PinMap'
import { FieldError } from '../../components/Checkout/FieldError'
import useScrollToError from '../../ui/hooks/useScrollToError'
import VoiceNote from '../../components/VoiceNote'
import { hasNote, savedVoiceUrl, unsent, voiceInput } from '../../utils/voiceNote'
import ModalDropdown from '../../components/Picker/ModalDropdown'
import ForceUpdate from '../../components/Update/ForceUpdate'
import { AppBar, Button, Chip, DText, radius, space, useDastras } from '../../ui/dastras'

const CREATE_ADDRESS = gql`
  ${createAddress}
`
const EDIT_ADDRESS = gql`
  ${editAddress}
`
const SELECT_ADDRESS = gql`
  ${selectAddress}
`

// Panjakent, until the zones are loaded
const DEFAULT_POINT = { latitude: 39.496, longitude: 67.61 }
const STREET = { latitudeDelta: 0.004, longitudeDelta: 0.004 }
const CITY = { latitudeDelta: 0.035, longitudeDelta: 0.035 }
const LANDMARK_MAX = 200
const LABELS = [
  { key: 'House', icon: 'home' },
  { key: 'Office', icon: 'bag' },
  { key: 'Other', icon: 'pin' }
]

const toPoint = (value) => {
  const latitude = Number(value?.latitude)
  const longitude = Number(value?.longitude)
  return Number.isFinite(latitude) && Number.isFinite(longitude) && (latitude || longitude) ? { latitude, longitude } : null
}

// The one screen where a delivery place is chosen: first choice, new address, edit of a saved one.
export default function AddNewAddress({ navigation, route }) {
  const params = route.params || {}
  const { id } = params
  const { t } = useTranslation()
  const { c, scheme, shadow } = useDastras()
  const Analytics = analytics()
  const inset = useSafeAreaInsets()
  const { isLoggedIn, profile } = useContext(UserContext)
  const { location, setLocation, cities } = useContext(LocationContext)
  const { getAddress } = useGeocoding()
  const { getCurrentLocation, getLocationPermission } = useLocation()
  const maps = mapsAvailable()

  // Words to start from: the edited address, or a point chosen earlier and not saved yet
  const [source] = useState(() => (id ? params : location && !location._id && !location.isDemoDefaultLocation ? location : null))
  const [start] = useState(() => toPoint(params) || toPoint(location))
  const [point, setPoint] = useState(() => start || toPoint(cities?.[0]) || DEFAULT_POINT)
  const [known, setKnown] = useState(!!start)
  const [line, setLine] = useState('')
  const [landmark, setLandmark] = useState(source?.details || '')
  const [label, setLabel] = useState((id && params.label) || 'House')
  const [asked, setAsked] = useState(!!params.askLandmark)
  const [voice, setVoice] = useState(null)
  const [locating, setLocating] = useState(false)
  const [notice, setNotice] = useState('')
  const [cityModalVisible, setCityModalVisible] = useState(false)
  const mapRef = useRef(null)
  const { scrollRef, mark, inputRef, scrollToError } = useScrollToError()
  const geocodeSeq = useRef(0)
  const dragged = useRef(false)

  const zone = checkLocationInCities(point, cities)
  const outside = known && cities.length > 0 && !zone
  const savedVoice = savedVoiceUrl(profile?.addresses, id)
  // A voice note says how to find the place as well as words do
  const spoken = hasNote(voice, savedVoice)
  const landmarkError = asked && !landmark.trim() && !spoken
  const firstChoice = !navigation.canGoBack()
  // The words put in for a voice-only address are not a street
  const street = line === t('voiceAddressLine') ? '' : line

  useLayoutEffect(() => {
    navigation.setOptions({ headerShown: false })
  }, [navigation])

  const moveTo = (next, delta = STREET) => {
    setPoint(next)
    setKnown(true)
    mapRef.current?.animateToRegion({ ...next, ...delta }, 500)
  }

  const locate = async (silent) => {
    setLocating(true)
    setNotice('')
    try {
      const { coords, error } = await getCurrentLocation()
      const next = !error && toPoint(coords)
      // A map already moved by hand is not pulled away
      if (silent && dragged.current) return
      if (next) {
        moveTo(next)
        if (!maps) setNotice(t('locationFound'))
      } else if (!silent) setNotice(t(maps ? 'moveMapInstead' : 'unableToGetLocation'))
    } catch (error) {
      logger.error('AddNewAddress: location failed', error)
      if (!silent) setNotice(t(maps ? 'moveMapInstead' : 'unableToGetLocation'))
    } finally {
      setLocating(false)
    }
  }

  useEffect(() => {
    Analytics.track(Analytics.events.NAVIGATE_TO_NEWADDRESS)
    // Without a point, start at the device if that is already allowed; asking waits for the button
    if (start) return
    getLocationPermission()
      .then(({ status }) => status === 'granted' && locate(true))
      .catch((error) => logger.error('AddNewAddress: permission check failed', error))
  }, [])

  // Zones may arrive after the screen
  useEffect(() => {
    const city = !known && toPoint(cities?.[0])
    if (!city) return
    setPoint(city)
    mapRef.current?.animateToRegion({ ...city, ...CITY }, 500)
  }, [cities])

  useEffect(() => {
    const seq = ++geocodeSeq.current
    const saved = toPoint(source)
    // While the pin stays on the saved point its own text is kept
    if (id && saved && samePoint(point, saved)) {
      setLine(addressLine(source.deliveryAddress))
      return
    }
    setLine('')
    if (!known) return
    getAddress(point.latitude, point.longitude)
      .then((response) => seq === geocodeSeq.current && setLine(addressLine(response.formattedAddress)))
      // Already logged; the words are enough
      .catch(() => {})
  }, [point, known])

  const onRegionChangeComplete = ({ latitude, longitude }) => {
    // Opening the keyboard resizes the map; that is not a move
    if (Keyboard.isVisible?.()) return
    if (!samePoint(point, { latitude, longitude })) setPoint({ latitude, longitude })
  }

  const leave = () => {
    if (navigation.canGoBack()) navigation.dispatch(StackActions.pop(stepsAfterSave(navigation.getState().routes)))
  }

  const [select] = useMutation(SELECT_ADDRESS, { onError: (error) => logger.error('AddNewAddress: select failed', error) })
  const [save, { loading }] = useMutation(id ? EDIT_ADDRESS : CREATE_ADDRESS, {
    onError: (error) => FlashMessage({ message: errorText(error, t) }),
    onCompleted: (data) => {
      const addresses = (data.createAddress || data.editAddress)?.addresses || []
      const saved = addresses.find((a) => (id ? a._id === id : a.selected))
      // Orders are sent with this object, so it carries the text and words just saved
      setLocation({
        _id: saved?._id,
        label,
        deliveryAddress: savedAddressText(street, landmark, source?.details) || (spoken ? t('voiceAddressLine') : ''),
        details: landmark.trim(),
        ...point,
        city: zone?.name
      })
      // Editing does not select the address on the server
      if (id) select({ variables: { id } })
      FlashMessage({ message: t('addressUpdated') })
      leave()
    }
  })

  const deliverHere = () => {
    const text = savedAddressText(street, landmark, source?.details) || (spoken ? t('voiceAddressLine') : '')
    // A guest only chooses a place; saving needs an account
    if (!isLoggedIn) {
      setLocation({ label: 'Location', deliveryAddress: text || t('errandPickTitle'), details: landmark.trim(), ...point, city: zone?.name })
      leave()
      return
    }
    // The city centre shown at the start is nobody's address
    if (maps && !known) {
      setNotice(t('moveMapInstead'))
      scrollRef.current?.scrollTo({ y: 0, animated: true })
      return
    }
    if (unsent(voice)) {
      setNotice(t('voiceUnsent'))
      scrollToError('landmark', null)
      return
    }
    if (!landmark.trim() && !spoken) {
      setAsked(true)
      scrollToError('landmark')
      return
    }
    save({
      variables: {
        addressInput: {
          ...(id ? { _id: id } : {}),
          latitude: `${point.latitude}`,
          longitude: `${point.longitude}`,
          deliveryAddress: text,
          details: landmark.trim(),
          label,
          ...voiceInput(voice)
        }
      }
    })
  }

  const locateButton = <Button variant='quiet' icon='pin' label={t('showMyLocation')} loading={locating} disabled={locating} onPress={() => locate(false)} />

  return (
    <KeyboardAvoidingView behavior='padding' style={{ flex: 1, backgroundColor: c.surface }}>
      <StatusBar barStyle={scheme === 'dark' ? 'light-content' : 'dark-content'} />
      <View style={{ paddingTop: inset.top }}>
        <AppBar title={t(id ? 'editAddress' : 'dsWhere')} onBack={firstChoice ? undefined : () => navigation.goBack()} backLabel={t('dsBack')} />
      </View>
      {maps && (
        <View style={ds.map}>
          <PinMap
            ref={mapRef}
            initialRegion={{ ...point, ...(known ? STREET : CITY) }}
            // A move asked for before the map was ready is lost
            onMapReady={() => mapRef.current?.animateToRegion({ ...point, ...(known ? STREET : CITY) }, 0)}
            onPanDrag={() => {
              dragged.current = true
              if (!known) setKnown(true)
            }}
            onRegionChangeComplete={onRegionChangeComplete}
          />
          <View style={ds.locate} pointerEvents='box-none'>{locateButton}</View>
        </View>
      )}
      <ScrollView ref={scrollRef} style={maps ? ds.sheet : { flex: 1 }} contentContainerStyle={ds.content} keyboardShouldPersistTaps='handled'>
        {!maps && (
          <>
            <DText variant='body' color='inkMuted'>{t('mapUnavailable')}</DText>
            {locateButton}
          </>
        )}
        {!!notice && <DText variant='caption' color='inkMuted' accessibilityLiveRegion='polite'>{notice}</DText>}
        {!!line && <DText variant='caption' color='inkMuted'>{line}</DText>}
        {outside && <DText variant='bodyStrong' color='danger' accessibilityLiveRegion='polite'>{t('dsNoDelivery')}</DText>}
        {(!known || outside || (!maps && cities.length > 1)) && cities.length > 0 && (
          <Button variant='ghost' label={t('dsLocPickCity')} onPress={() => setCityModalVisible(true)} />
        )}
        <View style={{ gap: space[2] }} onLayout={mark('landmark')}>
          <DText variant='h3'>{t('landmarkTitle')}</DText>
          <View style={[ds.field, { backgroundColor: c.surfaceRaised, borderColor: landmarkError ? c.danger : c.line }]}>
            <TextInput
              ref={inputRef('landmark')}
              autoFocus={!!params.askLandmark}
              style={[ds.input, { color: c.ink }]}
              placeholder={t('landmarkPlaceholder')}
              placeholderTextColor={c.inkMuted}
              value={landmark}
              onChangeText={setLandmark}
              onFocus={() => scrollToError('landmark')}
              maxLength={LANDMARK_MAX}
              multiline
              accessibilityLabel={t('landmarkTitle')}
            />
          </View>
          <FieldError message={landmarkError ? t('landmarkRequired') : ''} />
          {isLoggedIn && <VoiceNote draft={voice} savedUrl={savedVoice} onChange={(next) => { setNotice(''); setVoice(next) }} />}
        </View>
        {isLoggedIn && (
          <View style={ds.chips}>
            {LABELS.map(({ key, icon }) => (
              <Chip key={key} icon={icon} label={t(key)} selected={label === key} onPress={() => setLabel(key)} />
            ))}
          </View>
        )}
      </ScrollView>
      <View style={[ds.footer, { backgroundColor: c.surfaceRaised, paddingBottom: Math.max(inset.bottom, space[3]) }, shadow.float]}>
        <Button variant='primary' size='lg' block label={t('deliverHere')} loading={loading} disabled={loading || outside} onPress={deliverHere} />
      </View>
      <ModalDropdown
        visible={cityModalVisible}
        onClose={() => setCityModalVisible(false)}
        onItemPress={(city) => {
          setCityModalVisible(false)
          const next = toPoint(city)
          if (next) moveTo(next, CITY)
        }}
      />
      {firstChoice && <ForceUpdate />}
    </KeyboardAvoidingView>
  )
}

const ds = StyleSheet.create({
  map: { flex: 1, minHeight: 120 },
  locate: { position: 'absolute', left: space[3], right: space[3], bottom: space[3], alignItems: 'flex-end' },
  sheet: { flexGrow: 0, flexShrink: 1, maxHeight: '55%' },
  content: { padding: space[4], gap: space[3] },
  field: { borderWidth: 1, borderRadius: radius.md, paddingHorizontal: space[3], paddingVertical: space[2] },
  input: { fontFamily: 'Onest-Medium', fontSize: 16, paddingVertical: 0, minHeight: 56, textAlignVertical: 'top' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2], paddingVertical: 4 },
  footer: { paddingHorizontal: space[4], paddingTop: space[3] }
})
