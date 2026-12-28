import React, { useCallback, useContext, useEffect, useRef, useState } from 'react'
import { View, ScrollView, TextInput, Dimensions, StyleSheet } from 'react-native'
import { useMutation, useQuery } from '@apollo/client'
import gql from 'graphql-tag'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Modalize } from 'react-native-modalize'
import { useFocusEffect, StackActions } from '@react-navigation/native'
import { useTranslation } from 'react-i18next'
import { ERRAND_QUOTE } from '../../apollo/queries'
import { placeErrand } from '../../apollo/mutations'
import ConfigurationContext from '../../context/Configuration'
import { savedVoiceUrl } from '../../utils/voiceNote'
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
import useOrderSubmit from '../../utils/useOrderSubmit'
import useErrandDraft from '../../components/Errand/useErrandDraft'
import useScrollToError from '../../ui/hooks/useScrollToError'
import { FieldError } from '../../components/Checkout/FieldError'
import { joinPickup } from '../../utils/errandDraft'
import { AppBar, Button, Chip, ChipRow, DText, Icon, KeyboardAvoid, OptionRow, SheetRibbon, formatPrice, radius, space, useDastras } from '../../ui/dastras'

const PLACE_ERRAND = gql`
  ${placeErrand}
`
const { height: HEIGHT } = Dimensions.get('window')
// Errands are not tied to a venue's hours: every slot of the day is offered.
const ALL_DAY = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'].map((day) => ({ day, times: [{ startTime: ['00', '00'], endTime: ['23', '59'] }] }))

const toAddress = (location, configuration) => ({
  ...(location._id ? { _id: location._id } : {}),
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
  const { location, setLocation } = useContext(LocationContext)
  const ownLocation = useRef(location).current
  const askPushPermission = usePushPermission()
  const scheduleRef = useRef(null)
  const { submit: sendOrder, showError } = useOrderSubmit('errand')

  // What was searched for and not found, if the form is opened from search
  const [details, setDetails] = useState(route.params?.details || '')
  const [where, setWhere] = useState('')
  const [budget, setBudget] = useState('')
  const [comment, setComment] = useState('')
  const [pickupAddress, setPickupAddress] = useState('')
  const [pickupLandmark, setPickupLandmark] = useState('')
  const [pickupPoint, setPickupPoint] = useState(null)
  const [forOther, setForOther] = useState(false)
  const [recipientName, setRecipientName] = useState('')
  const [recipientPhone, setRecipientPhone] = useState(DEFAULT_RECIPIENT_PHONE)
  const [recipientErrors, setRecipientErrors] = useState({})
  const [lastRecipient, setLastRecipient] = useState(null)
  const [payer, setPayer] = useState('SENDER')
  const [scheduledFor, setScheduledFor] = useState(null)
  // A time already sent is not re-checked: the server may have the order, and a new time would place a second one
  const sentTime = useRef(null)
  const [runAt, setRunAt] = useState(null)
  const [fieldErrors, setFieldErrors] = useState({})
  const { scrollRef, mark, inputRef, scrollToError } = useScrollToError()

  const maxPurchase = Number(configuration?.errandMaxPurchase) || 0
  const latitude = Number(location?.latitude)
  const longitude = Number(location?.longitude)
  // The courier needs a saved address with a landmark
  const addressReady = !!(location?._id || configuration?.enableCustomerDemoMode)
  const spoken = !!savedVoiceUrl(profile?.addresses, location?._id)
  const hasLocation = Number.isFinite(latitude) && Number.isFinite(longitude) && !!(latitude || longitude)

  useEffect(() => {
    loadLastRecipient().then(setLastRecipient)
  }, [])

  // The parcel starts from a saved address only; a city or raw point must be picked explicitly.
  useEffect(() => {
    if (!parcel || !location?._id || !hasLocation) return
    setPickupPoint({ latitude, longitude })
    if (location.deliveryAddress && location.deliveryAddress !== 'Current Location') setPickupAddress(location.deliveryAddress)
    setPickupLandmark(location.details || '')
  }, [])

  const draft = { details, where, budget, comment, pickupAddress, pickupLandmark, pickupPoint, forOther, recipientName, recipientPhone, payer, scheduledFor, sentFor: sentTime.current, runAt }
  const dropDraft = useErrandDraft(kind, draft, (saved) => {
    const setters = { details: setDetails, where: setWhere, budget: setBudget, comment: setComment, forOther: setForOther, recipientName: setRecipientName, recipientPhone: setRecipientPhone, payer: setPayer, scheduledFor: setScheduledFor, runAt: setRunAt }
    // Without a saved pickup point the words filled in from the address stay
    if (saved.pickupPoint) Object.assign(setters, { pickupPoint: setPickupPoint, pickupAddress: setPickupAddress, pickupLandmark: setPickupLandmark })
    else Object.assign(setters, saved.pickupAddress && { pickupAddress: setPickupAddress }, saved.pickupLandmark && { pickupLandmark: setPickupLandmark })
    if (route.params?.details) delete setters.details
    sentTime.current = saved.sentFor || null
    for (const [key, set] of Object.entries(setters)) {
      if (saved[key] !== undefined) set(saved[key])
    }
  })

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
    // No quote yet: a restored run must not be dropped before the server lists the runs
    if (quote) setRunAt((prev) => (prev && nextRuns.includes(prev) ? prev : nextRuns[0] || null))
  }, [quote])

  const [mutate, { loading }] = useMutation(PLACE_ERRAND, { onError: showError })
  const onPlaced = (data) => {
    dropDraft()
    askPushPermission(PUSH_MOMENT.FIRST_ORDER)
    reFetchOrders()
    // The recipient's address must not stay for the customer's next order
    if ((parcel || forOther) && ownLocation?._id) setLocation(ownLocation)
    navigation.dispatch(StackActions.popToTop())
    navigation.navigate('OrderDetail', { _id: data?.placeErrand?._id, order: data?.placeErrand })
  }

  const addressLabel = location?.deliveryAddress === 'Current Location' ? t('currentLocation') : location?.deliveryAddress

  // A guest only pins a point: saved addresses need an account
  const openAddressPicker = () => {
    if (!isLoggedIn || (profile?.addresses && !profile.addresses.length)) {
      navigation.navigate('AddNewAddress', { latitude: location?.latitude, longitude: location?.longitude })
    } else {
      navigation.navigate('Addresses', { pick: true })
    }
  }

  // Words for a saved address, or a point to be saved
  const saveAddress = (askLandmark) => {
    const saved = location?._id ? { id: location._id, label: location.label, deliveryAddress: location.deliveryAddress, details: location.details, latitude, longitude } : {}
    navigation.navigate('AddNewAddress', { ...saved, askLandmark })
  }

  const pickOnMap = () => navigation.navigate('PickPoint', { latitude: pickupPoint?.latitude ?? latitude, longitude: pickupPoint?.longitude ?? longitude })

  const findErrors = () => {
    const errors = {}
    if (details.trim().length < 3) errors.details = t('errandDetailsRequired')
    const amount = Number(String(budget).replace(',', '.'))
    if (budget && (!(amount > 0) || (maxPurchase && amount > maxPurchase))) errors.budget = t('errandBudgetTooBig', { max: formatPrice(maxPurchase) })
    if (parcel && !pickupLandmark.trim()) errors.pickupLandmark = t('landmarkRequired')
    if (parcel && !pickupPoint) errors.pickup = t('errandPickupRequired')
    else if (parcel && hasLocation && Math.abs(pickupPoint.latitude - latitude) < 0.0003 && Math.abs(pickupPoint.longitude - longitude) < 0.0003) errors.address = t('errandSamePlace') // ~30 m
    return errors
  }
  const currentErrors = findErrors()
  // An error stays next to its field until the field is right
  const errorOf = (key) => (fieldErrors[key] ? currentErrors[key] : undefined)
  const timeError = fieldErrors.time && (isRun ? !runAt && t('dsRunNone') : !scheduledFor && t('dsScheduleHint'))

  function validate() {
    const errors = findErrors()
    setFieldErrors(errors)
    let ok = !Object.keys(errors).length
    if (parcel || forOther) {
      const rErrors = {}
      if (!recipientName.trim()) rErrors.name = t('dsRecipientNameRequired')
      if (!isValidRecipientPhone(recipientPhone)) rErrors.phone = t('dsRecipientPhoneInvalid')
      setRecipientErrors(rErrors)
      ok = ok && !rErrors.name && !rErrors.phone
    }
    if (!ok) {
      // In the order of the screen
      const first = ['details', 'pickup', 'pickupLandmark', 'budget', 'address'].find((key) => errors[key]) || 'recipient'
      const recipientInput = recipientName.trim() ? 'recipientPhone' : 'recipientName'
      scrollToError(first === 'pickupLandmark' ? 'pickup' : first, first === 'recipient' ? recipientInput : first)
      return false
    }
    if (!hasLocation) {
      openAddressPicker()
      return false
    }
    if (blocked) {
      FlashMessage({ message: quote.message || t('dsNoDelivery') })
      return false
    }
    if (isRun && !runAt) {
      setFieldErrors({ time: true })
      scrollToError('time')
      return false
    }
    if (isScheduled && !isRun && scheduledFor !== sentTime.current && scheduledFor < Date.now() + SCHEDULE_MIN_LEAD_MIN * 60000) {
      setScheduledFor(null)
      setFieldErrors({ time: true })
      scrollToError('time')
      return false
    }
    // Asked only now; sign-in returns here with the form as it was
    if (!isLoggedIn) {
      navigation.navigate('PhoneNumber', { signIn: true })
      return false
    }
    if (!addressReady) {
      saveAddress()
      return false
    }
    if (location._id && !location.details?.trim() && !spoken) {
      setFieldErrors({ address: true })
      scrollToError('address')
      saveAddress(true)
      return false
    }
    return true
  }

  function submit() {
    if (!validate()) return
    const input = { kind, details: details.trim(), address: toAddress(location, configuration) }
    if (comment.trim()) input.instructions = comment.trim()
    sentTime.current = scheduledFor
    if (isScheduled) input.scheduledFor = isRun ? runAt : new Date(scheduledFor).toISOString()
    if (parcel) {
      input.pickup = { address: joinPickup(pickupAddress, pickupLandmark), latitude: pickupPoint.latitude, longitude: pickupPoint.longitude }
      input.payer = payer
    } else {
      if (where.trim()) input.pickup = { address: where.trim() }
      if (budget) input.budget = Number(String(budget).replace(',', '.'))
    }
    if (parcel || forOther) {
      input.recipient = { name: recipientName.trim(), phone: normalizeRecipientPhone(recipientPhone) }
      saveLastRecipient(input.recipient)
    }
    sendOrder(input, (idempotencyKey) => mutate({ variables: { input: { ...input, idempotencyKey } } }), onPlaced)
  }

  const addressError = fieldErrors.address && !currentErrors.address && !location?.details?.trim() && !spoken
  const input = (error, extra) => [ds.input, extra, { color: c.ink, borderColor: error ? c.danger : c.line, backgroundColor: c.surface }]
  const fee = quote?.available ? Number(quote.fee) : null

  return (
    <KeyboardAvoid behavior='padding' style={{ flex: 1, backgroundColor: c.surface }}>
      <View style={{ paddingTop: inset.top, backgroundColor: c.surface }}>
        <AppBar title={t(parcel ? 'errandParcel' : 'errandShopping')} onBack={() => navigation.goBack()} backLabel={t('dsBack')} />
      </View>
      <ScrollView ref={scrollRef} keyboardShouldPersistTaps='handled' contentContainerStyle={ds.content} showsVerticalScrollIndicator={false}>
        <View style={ds.block} onLayout={mark('details')}>
          <DText variant='h3'>{t(parcel ? 'errandWhatToSend' : 'errandWhatToBuy')}</DText>
          <TextInput
            ref={inputRef('details')}
            value={details}
            onChangeText={setDetails}
            multiline
            textAlignVertical='top'
            maxLength={2000}
            placeholder={t(parcel ? 'errandSendHint' : 'errandBuyHint')}
            placeholderTextColor={c.inkMuted}
            style={input(errorOf('details'), ds.multiline)}
          />
          <FieldError message={errorOf('details')} />
        </View>

        {parcel
          ? (
            <View style={ds.block} onLayout={mark('pickup')}>
              <DText variant='h3'>{t('errandFrom')}</DText>
              <TextInput value={pickupAddress} onChangeText={setPickupAddress} placeholder={t('errandFromAddress')} placeholderTextColor={c.inkMuted} style={input()} />
              <OptionRow icon='pin' title={t(pickupPoint ? 'errandPointSet' : 'errandPointPick')} sub={t('dsChange')} hideControl onPress={pickOnMap} />
              <FieldError message={errorOf('pickup')} />
              <DText variant='label' color='inkMuted'>{t('landmarkTitle')}</DText>
              <TextInput ref={inputRef('pickupLandmark')} value={pickupLandmark} onChangeText={setPickupLandmark} maxLength={200} placeholder={t('landmarkPlaceholder')} placeholderTextColor={c.inkMuted} accessibilityLabel={t('landmarkTitle')} style={input(errorOf('pickupLandmark'))} />
              <FieldError message={errorOf('pickupLandmark')} />
            </View>
            )
          : (
            <>
              <View style={ds.block}>
                <DText variant='h3'>{t('errandWhere')}</DText>
                <TextInput value={where} onChangeText={setWhere} placeholder={t('errandWhereHint')} placeholderTextColor={c.inkMuted} style={input()} />
              </View>
              <View style={ds.block} onLayout={mark('budget')}>
                <DText variant='h3'>{t('errandBudget')}</DText>
                <TextInput ref={inputRef('budget')} value={budget} onChangeText={setBudget} keyboardType='decimal-pad' placeholder='0' placeholderTextColor={c.inkMuted} style={input(errorOf('budget'))} />
                <DText variant='caption' style={{ color: errorOf('budget') ? c.danger : c.inkMuted }} accessibilityLiveRegion='polite'>
                  {errorOf('budget') || (maxPurchase ? t('errandBudgetLimit', { max: formatPrice(maxPurchase) }) : '')}
                </DText>
              </View>
            </>
            )}

        <View style={ds.block} onLayout={mark('address')}>
          <DText variant='h3'>{t(parcel ? 'errandTo' : 'dsWhere')}</DText>
          <OptionRow icon='pin' title={(hasLocation && addressLabel) || t('dsChooseAddress')} sub={t('dsChange')} hideControl onPress={openAddressPicker} />
          <FieldError message={errorOf('address') || (addressError ? t('landmarkRequired') : '')} />
          {isLoggedIn && hasLocation && (!addressReady || addressError) && (
            <>
              {!addressReady && <DText variant='caption' color='inkMuted'>{t('errandSaveAddressHint')}</DText>}
              <Button variant='quiet' size='sm' label={t('saveAddress')} onPress={() => saveAddress(addressError)} />
            </>
          )}
        </View>

        <View onLayout={mark('recipient')}>
          <RecipientFields
            always={parcel}
            hint={parcel ? t('dsRecipientCall') : undefined}
            forOther={forOther}
            onToggle={() => { setForOther((on) => !on); setRecipientErrors({}) }}
            name={recipientName}
            setName={setRecipientName}
            phone={recipientPhone}
            setPhone={setRecipientPhone}
            errors={recipientErrors}
            last={lastRecipient}
            inputRef={inputRef}
            onUseLast={() => { setRecipientName(lastRecipient.name); setRecipientPhone(lastRecipient.phone); setRecipientErrors({}) }}
            t={t}
          />
        </View>

        {parcel && (
          <View style={ds.block}>
            <DText variant='h3'>{t('errandPayer')}</DText>
            <ChipRow style={{ paddingHorizontal: 0 }}>
              <Chip label={t('errandPayerSender')} selected={payer === 'SENDER'} onPress={() => setPayer('SENDER')} />
              <Chip label={t('errandPayerRecipient')} selected={payer === 'RECIPIENT'} onPress={() => setPayer('RECIPIENT')} />
            </ChipRow>
          </View>
        )}

        <View style={ds.block} onLayout={mark('time')}>
        <OptionRow
          icon='clock'
          title={isRun
            ? (runAt ? t('dsDeliverWhen', { when: formatRunAt(runAt, t) }) : t('dsRunNone'))
            : scheduledFor ? t('dsDeliverWhen', { when: formatScheduledAt(scheduledFor, t) }) : t('dsAsap')}
          sub={isRun ? t('dsRunDelivery', { area: quote.areaTitle }) : t('dsChange')}
          hideControl
          onPress={() => scheduleRef.current?.open()}
        />
        <FieldError message={timeError} />
        </View>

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
            ? <RunSheet areaTitle={quote.areaTitle} runs={nextRuns} value={runAt} t={t} onApply={(value) => { setRunAt(value); setFieldErrors({}); scheduleRef.current.close() }} />
            : <ScheduleSheet openingTimes={ALL_DAY} value={scheduledFor} t={t} onApply={(value) => { setScheduledFor(value); setFieldErrors({}); scheduleRef.current.close() }} />}
        </View>
      </Modalize>
    </KeyboardAvoid>
  )
}

const ds = StyleSheet.create({
  content: { padding: space[4], gap: space[5], paddingBottom: space[8] },
  block: { gap: space[2] },
  input: { minHeight: 48, borderWidth: 1, borderRadius: radius.sm, paddingHorizontal: space[3], fontFamily: 'Onest-Regular', fontSize: 15 },
  multiline: { minHeight: 140, paddingTop: space[3] },
  comment: { minHeight: 80, paddingTop: space[3] },
  warning: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  bottom: { paddingHorizontal: space[4], paddingTop: space[3] },
  sheet: { padding: space[4], paddingTop: space[6], gap: space[3] }
})
