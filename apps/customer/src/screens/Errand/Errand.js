import React, { useCallback, useContext, useEffect, useRef, useState } from 'react'
import { View, ScrollView, TextInput, Dimensions, StyleSheet } from 'react-native'
import { useMutation, useQuery } from '@apollo/client'
import gql from 'graphql-tag'
import * as Crypto from 'expo-crypto'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Modalize } from 'react-native-modalize'
import { useFocusEffect, StackActions } from '@react-navigation/native'
import { useTranslation } from 'react-i18next'
import { ERRAND_QUOTE } from '../../apollo/queries'
import { placeErrand } from '../../apollo/mutations'
import ConfigurationContext from '../../context/Configuration'
import UserContext from '../../context/User'
import OrdersContext from '../../context/Orders'
import { LocationContext } from '../../context/Location'
import { FlashMessage } from '../../ui/FlashMessage/FlashMessage'
import { PUSH_MOMENT, usePushPermission } from '../../mode/usePushPermission'
import { RecipientFields } from '../../components/Checkout/RecipientFields'
import { RunSheet, ScheduleSheet } from '../../components/Checkout/ScheduleSheet'
import { SCHEDULE_MIN_LEAD_MIN, formatRunAt, formatScheduledAt } from '../../utils/schedule'
import { DEFAULT_RECIPIENT_PHONE, isValidRecipientPhone, loadLastRecipient, normalizeRecipientPhone, saveLastRecipient } from '../../utils/recipient'
import { ERRAND_PARCEL, ERRAND_SHOPPING, takePickedPoint } from '../../utils/errand'
import useNetworkStatus from '../../utils/useNetworkStatus'
import ErrorView from '../../components/ErrorView/ErrorView'
import { AppBar, Button, Chip, ChipRow, DText, Icon, OptionRow, SheetRibbon, formatPrice, radius, space, useDastras } from '../../ui/dastras'

const PLACE_ERRAND = gql`
  ${placeErrand}
`
const { height: HEIGHT } = Dimensions.get('window')
// Errands are not tied to a venue's hours: every slot of the day is offered.
const ALL_DAY = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'].map((day) => ({ day, times: [{ startTime: ['00', '00'], endTime: ['23', '59'] }] }))

const toAddress = (location, configuration) => ({
  label: location.label,
  deliveryAddress: location.deliveryAddress,
  details: location.details,
  longitude: '' + location.longitude,
  latitude: '' + location.latitude,
  isDemoDefaultLocation: !!(configuration?.enableCustomerDemoMode || location.isDemoDefaultLocation),
  demoZoneId: location.demoZoneId || configuration?.customerDemoZoneId || null
})

// One form for "Buy and bring" (SHOPPING) and a parcel (PARCEL).
export default function Errand({ navigation, route }) {
  const kind = route.params?.kind === ERRAND_PARCEL ? ERRAND_PARCEL : ERRAND_SHOPPING
  const parcel = kind === ERRAND_PARCEL
  const { t } = useTranslation()
  const { c, shadow } = useDastras()
  const inset = useSafeAreaInsets()
  const configuration = useContext(ConfigurationContext)
  const { profile, isLoggedIn } = useContext(UserContext)
  const { reFetchOrders } = useContext(OrdersContext)
  const { location } = useContext(LocationContext)
  const askPushPermission = usePushPermission()
  const scheduleRef = useRef(null)
  const idempotencyRef = useRef(null)
  const { isConnected } = useNetworkStatus()

  const [details, setDetails] = useState('')
  const [where, setWhere] = useState('')
  const [budget, setBudget] = useState('')
  const [comment, setComment] = useState('')
  const [pickupAddress, setPickupAddress] = useState('')
  const [pickupPoint, setPickupPoint] = useState(null)
  const [forOther, setForOther] = useState(false)
  const [recipientName, setRecipientName] = useState('')
  const [recipientPhone, setRecipientPhone] = useState(DEFAULT_RECIPIENT_PHONE)
  const [recipientErrors, setRecipientErrors] = useState({})
  const [lastRecipient, setLastRecipient] = useState(null)
  const [payer, setPayer] = useState('SENDER')
  const [scheduledFor, setScheduledFor] = useState(null)
  const [runAt, setRunAt] = useState(null)
  const [fieldErrors, setFieldErrors] = useState({})

  const maxPurchase = Number(configuration?.errandMaxPurchase) || 0
  const latitude = Number(location?.latitude)
  const longitude = Number(location?.longitude)
  // The courier needs a saved address with a landmark, as in Checkout
  const addressReady = !!(location?._id || configuration?.enableCustomerDemoMode)
  const hasLocation = Number.isFinite(latitude) && Number.isFinite(longitude) && !!(latitude || longitude)

  useEffect(() => {
    loadLastRecipient().then(setLastRecipient)
  }, [])

  // The parcel starts from a saved address only; a city or raw point must be picked explicitly.
  useEffect(() => {
    if (!parcel || !location?._id || !hasLocation) return
    setPickupPoint({ latitude, longitude })
    if (location.deliveryAddress && location.deliveryAddress !== 'Current Location') setPickupAddress(location.deliveryAddress)
  }, [])

  useFocusEffect(
    useCallback(() => {
      const picked = takePickedPoint()
      if (picked) setPickupPoint(picked)
    }, [])
  )

  const { data: quoteData } = useQuery(ERRAND_QUOTE, {
    variables: {
      kind,
      latitude,
      longitude,
      ...(parcel && pickupPoint ? { pickupLatitude: pickupPoint.latitude, pickupLongitude: pickupPoint.longitude } : {})
    },
    skip: !hasLocation || (parcel && !pickupPoint),
    fetchPolicy: 'network-only'
  })
  const quote = quoteData?.errandQuote
  const blocked = !!quote && !quote.available
  const nextRuns = quote?.available ? quote.nextRuns || [] : []
  const isRun = !!quote?.available && !!quote.runTimes?.length
  const isScheduled = isRun ? !!runAt : !!scheduledFor

  useEffect(() => {
    setRunAt((prev) => (prev && nextRuns.includes(prev) ? prev : nextRuns[0] || null))
  }, [quote])

  const [mutate, { loading }] = useMutation(PLACE_ERRAND, {
    onCompleted: (data) => {
      idempotencyRef.current = null
      askPushPermission(PUSH_MOMENT.FIRST_ORDER)
      reFetchOrders()
      navigation.dispatch(StackActions.popToTop())
      navigation.navigate('OrderDetail', { _id: data?.placeErrand?._id, order: data?.placeErrand })
    },
    onError: (error) => FlashMessage({ message: error?.graphQLErrors?.[0]?.message || t('networkError'), duration: 4000 })
  })

  const openAddressPicker = () => {
    if (!isLoggedIn) {
      navigation.navigate('CreateAccount')
    } else if (profile?.addresses && !profile.addresses.length) {
      navigation.navigate('AddNewAddress', { prevScreen: route.name, latitude: location?.latitude, longitude: location?.longitude })
    } else {
      navigation.navigate('CartAddress', { address: location, returnTo: route.name })
    }
  }

  const pickOnMap = () => navigation.navigate('PickPoint', { latitude: pickupPoint?.latitude ?? latitude, longitude: pickupPoint?.longitude ?? longitude })

  function validate() {
    const errors = {}
    if (details.trim().length < 3) errors.details = t('errandDetailsRequired')
    const amount = Number(String(budget).replace(',', '.'))
    if (budget && (!(amount > 0) || (maxPurchase && amount > maxPurchase))) errors.budget = t('errandBudgetTooBig', { max: formatPrice(maxPurchase) })
    if (parcel && (!pickupAddress.trim() || !pickupPoint)) errors.pickup = t('errandPickupRequired')
    else if (parcel && hasLocation && Math.abs(pickupPoint.latitude - latitude) < 0.0003 && Math.abs(pickupPoint.longitude - longitude) < 0.0003) errors.pickup = t('errandSamePlace')  // ~30 m
    setFieldErrors(errors)
    let ok = !Object.keys(errors).length
    if (parcel || forOther) {
      const rErrors = {}
      if (!recipientName.trim()) rErrors.name = t('dsRecipientNameRequired')
      if (!isValidRecipientPhone(recipientPhone)) rErrors.phone = t('dsRecipientPhoneInvalid')
      setRecipientErrors(rErrors)
      ok = ok && !rErrors.name && !rErrors.phone
    }
    if (!ok) return false
    if (!hasLocation || !addressReady) {
      openAddressPicker()
      return false
    }
    if (blocked) {
      FlashMessage({ message: quote.message || t('dsNoDelivery') })
      return false
    }
    if (isRun && !runAt) {
      FlashMessage({ message: t('dsRunNone') })
      return false
    }
    if (isScheduled && !isRun && scheduledFor < Date.now() + SCHEDULE_MIN_LEAD_MIN * 60000) {
      setScheduledFor(null)
      FlashMessage({ message: t('dsScheduleHint') })
      return false
    }
    return true
  }

  function submit() {
    if (!validate()) return
    const input = { kind, details: details.trim(), address: toAddress(location, configuration) }
    if (comment.trim()) input.instructions = comment.trim()
    if (isScheduled) input.scheduledFor = isRun ? runAt : new Date(scheduledFor).toISOString()
    if (parcel) {
      input.pickup = { address: pickupAddress.trim(), latitude: pickupPoint.latitude, longitude: pickupPoint.longitude }
      input.payer = payer
    } else {
      if (where.trim()) input.pickup = { address: where.trim() }
      if (budget) input.budget = Number(String(budget).replace(',', '.'))
    }
    if (parcel || forOther) {
      input.recipient = { name: recipientName.trim(), phone: normalizeRecipientPhone(recipientPhone) }
      saveLastRecipient(input.recipient)
    }
    const fingerprint = JSON.stringify(input)
    if (idempotencyRef.current?.fingerprint !== fingerprint) idempotencyRef.current = { fingerprint, key: Crypto.randomUUID() }
    input.idempotencyKey = idempotencyRef.current.key
    mutate({ variables: { input } })
  }

  if (!isConnected) return <ErrorView refetchFunctions={[]} />

  const addressLabel = location?.deliveryAddress === 'Current Location' ? t('currentLocation') : location?.deliveryAddress
  const input = (error, extra) => [ds.input, extra, { color: c.ink, borderColor: error ? c.danger : c.line, backgroundColor: c.surface }]
  const fee = quote?.available ? Number(quote.fee) : null

  return (
    <View style={{ flex: 1, backgroundColor: c.surface }}>
      <View style={{ paddingTop: inset.top, backgroundColor: c.surface }}>
        <AppBar title={t(parcel ? 'errandParcel' : 'errandShopping')} onBack={() => navigation.goBack()} backLabel={t('dsBack')} />
      </View>
      <ScrollView keyboardShouldPersistTaps='handled' contentContainerStyle={ds.content} showsVerticalScrollIndicator={false}>
        <View style={ds.block}>
          <DText variant='h3'>{t(parcel ? 'errandWhatToSend' : 'errandWhatToBuy')}</DText>
          <TextInput
            value={details}
            onChangeText={setDetails}
            multiline
            textAlignVertical='top'
            maxLength={2000}
            placeholder={t(parcel ? 'errandSendHint' : 'errandBuyHint')}
            placeholderTextColor={c.inkMuted}
            style={input(fieldErrors.details, ds.multiline)}
          />
          {!!fieldErrors.details && <DText variant='caption' style={{ color: c.danger }}>{fieldErrors.details}</DText>}
        </View>

        {parcel
          ? (
            <View style={ds.block}>
              <DText variant='h3'>{t('errandFrom')}</DText>
              <TextInput value={pickupAddress} onChangeText={setPickupAddress} placeholder={t('errandFromAddress')} placeholderTextColor={c.inkMuted} style={input(fieldErrors.pickup)} />
              <OptionRow icon='pin' title={t(pickupPoint ? 'errandPointSet' : 'errandPointPick')} sub={t('dsChange')} hideControl onPress={pickOnMap} />
              {!!fieldErrors.pickup && <DText variant='caption' style={{ color: c.danger }}>{fieldErrors.pickup}</DText>}
            </View>
            )
          : (
            <>
              <View style={ds.block}>
                <DText variant='h3'>{t('errandWhere')}</DText>
                <TextInput value={where} onChangeText={setWhere} placeholder={t('errandWhereHint')} placeholderTextColor={c.inkMuted} style={input()} />
              </View>
              <View style={ds.block}>
                <DText variant='h3'>{t('errandBudget')}</DText>
                <TextInput value={budget} onChangeText={setBudget} keyboardType='decimal-pad' placeholder='0' placeholderTextColor={c.inkMuted} style={input(fieldErrors.budget)} />
                <DText variant='caption' style={fieldErrors.budget ? { color: c.danger } : { color: c.inkMuted }}>
                  {fieldErrors.budget || (maxPurchase ? t('errandBudgetLimit', { max: formatPrice(maxPurchase) }) : '')}
                </DText>
              </View>
            </>
            )}

        <View style={ds.block}>
          <DText variant='h3'>{t(parcel ? 'errandTo' : 'dsWhere')}</DText>
          <OptionRow icon='pin' title={(addressReady && addressLabel) || t('dsChooseAddress')} sub={t('dsChange')} hideControl onPress={openAddressPicker} />
        </View>

        <RecipientFields
          always={parcel}
          forOther={forOther}
          onToggle={() => { setForOther((on) => !on); setRecipientErrors({}) }}
          name={recipientName}
          setName={setRecipientName}
          phone={recipientPhone}
          setPhone={setRecipientPhone}
          errors={recipientErrors}
          last={lastRecipient}
          onUseLast={() => { setRecipientName(lastRecipient.name); setRecipientPhone(lastRecipient.phone); setRecipientErrors({}) }}
          t={t}
        />

        {parcel && (
          <View style={ds.block}>
            <DText variant='h3'>{t('errandPayer')}</DText>
            <ChipRow style={{ paddingHorizontal: 0 }}>
              <Chip label={t('errandPayerSender')} selected={payer === 'SENDER'} onPress={() => setPayer('SENDER')} />
              <Chip label={t('errandPayerRecipient')} selected={payer === 'RECIPIENT'} onPress={() => setPayer('RECIPIENT')} />
            </ChipRow>
          </View>
        )}

        <OptionRow
          icon='clock'
          title={isRun
            ? (runAt ? t('dsDeliverWhen', { when: formatRunAt(runAt, t) }) : t('dsRunNone'))
            : scheduledFor ? t('dsDeliverWhen', { when: formatScheduledAt(scheduledFor, t) }) : t('dsAsap')}
          sub={isRun ? t('dsRunDelivery', { area: quote.areaTitle }) : t('dsChange')}
          hideControl
          onPress={() => scheduleRef.current?.open()}
        />

        <View style={ds.block}>
          <DText variant='h3'>{t('orderComment')}</DText>
          <TextInput value={comment} onChangeText={setComment} multiline textAlignVertical='top' placeholder={t('errandCommentHint')} placeholderTextColor={c.inkMuted} style={input(false, ds.comment)} />
        </View>

        {blocked && <DText variant='caption' style={{ color: c.danger }}>{quote.message || t('dsNoDelivery')}</DText>}
        <View style={{ gap: space[1] }}>
          <DText variant='caption' color='inkMuted'>{t(parcel ? (payer === 'RECIPIENT' ? 'errandRecipientPays' : 'errandCashParcel') : 'errandCashNote')}</DText>
          <View style={ds.warning}>
            <Icon name='close' size={16} color={c.danger} />
            <DText variant='caption' style={{ color: c.danger, flex: 1 }}>{t('errandForbidden')}</DText>
          </View>
        </View>
      </ScrollView>

      <View style={[ds.bottom, { backgroundColor: c.surfaceRaised, paddingBottom: Math.max(inset.bottom, space[3]) }, shadow.float]}>
        {fee != null && <DText variant='bodyStrong' style={{ marginBottom: space[2] }}>{t('errandFee', { fee: formatPrice(fee) })}</DText>}
        <Button variant='primary' size='lg' block loading={loading} disabled={blocked} label={t('errandSend')} onPress={submit} />
      </View>

      <Modalize
        ref={scheduleRef}
        withHandle={false}
        modalHeight={HEIGHT * 0.7}
        modalStyle={{ backgroundColor: c.surfaceRaised, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl }}
        overlayStyle={{ backgroundColor: 'rgba(12, 26, 79, 0.55)' }}
      >
        <View style={ds.sheet}>
          <SheetRibbon />
          {isRun
            ? <RunSheet areaTitle={quote.areaTitle} runs={nextRuns} value={runAt} t={t} onApply={(value) => { setRunAt(value); scheduleRef.current.close() }} />
            : <ScheduleSheet openingTimes={ALL_DAY} value={scheduledFor} t={t} onApply={(value) => { setScheduledFor(value); scheduleRef.current.close() }} />}
        </View>
      </Modalize>
    </View>
  )
}

const ds = StyleSheet.create({
  content: { padding: space[4], gap: space[5], paddingBottom: space[8] },
  block: { gap: space[2] },
  input: { height: 48, borderWidth: 1, borderRadius: radius.sm, paddingHorizontal: space[3], fontFamily: 'Onest-Regular', fontSize: 15 },
  multiline: { height: 140, paddingTop: space[3] },
  comment: { height: 80, paddingTop: space[3] },
  warning: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  bottom: { paddingHorizontal: space[4], paddingTop: space[3] },
  sheet: { padding: space[4], paddingTop: space[6], gap: space[3] }
})
