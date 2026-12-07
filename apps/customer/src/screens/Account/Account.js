import React, { useState, useRef, useContext, useEffect, useMemo } from 'react'
import { View, KeyboardAvoidingView, Platform, StatusBar, Modal, Pressable, ScrollView, AppState, Linking, Switch, StyleSheet } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useMutation } from '@apollo/client'
import gql from 'graphql-tag'
import { Deactivate, pushToken, updateNotificationStatus } from '../../apollo/mutations'
import { theme } from '../../utils/themeColors'
import UserContext from '../../context/User'
import ThemeContext from '../../ui/ThemeContext/ThemeContext'
import { FlashMessage } from '../../ui/FlashMessage/FlashMessage'
import { useNavigation } from '@react-navigation/native'
import analytics from '../../utils/analytics'
import { useTranslation } from 'react-i18next'
import NavRow from '../../components/Profile/NavRow'
import LogoutModal from '../../components/Sidebar/LogoutModal/LogoutModal'
import * as Notifications from 'expo-notifications'
import * as Device from 'expo-device'
import LanguageModal, { languageTypes } from '../../components/LanguageModalize/LanguageModal'
import AsyncStorage from '@react-native-async-storage/async-storage'
import * as Localization from 'expo-localization'
import Constants from 'expo-constants'

import useNetworkStatus from '../../utils/useNetworkStatus'
import ErrorView from '../../components/ErrorView/ErrorView'
import { AppBar, Button, Card, DText, Icon, IconButton, SectionHead, Spinner, StatusPill, radius, space, useDastras } from '../../ui/dastras'

const PUSH_TOKEN = gql`
  ${pushToken}
`
const UPDATE_NOTIFICATION_TOKEN = gql`
  ${updateNotificationStatus}
`

const DEACTIVATE = gql`
  ${Deactivate}
`

function Account(props) {
  const Analytics = analytics()
  const navigation = useNavigation()
  const { t, i18n } = useTranslation()
  const [toggleView, setToggleView] = useState(true)
  const [showPass, setShowPass] = useState(false)
  const [modalVisible, setModalVisible] = useState(false)
  const [lngModalVisible, setLngModalVisible] = useState(false)
  const [deleteModalVisible, setDeleteModalVisible] = useState(false)
  const [selectedLanguage, setselectedLanguage] = useState('')
  const [spinnerLoading, setSpinnerLoading] = useState(false)
  // Once the profile has rendered once, we never blank the screen for a
  // background refetch again (prevents the toggle-triggered content flicker).
  const hasLoadedProfileRef = useRef(false)
  const stableProfileRef = useRef(null)

  const [orderNotification, orderNotificationSetter] = useState()
  const [offerNotification, offerNotificationSetter] = useState()
  const [btnText, setBtnText] = useState(null)
  const [uploadToken] = useMutation(PUSH_TOKEN)
  const { logout } = useContext(UserContext)
  const themeContext = useContext(ThemeContext)
  const { isConnected: connect } = useNetworkStatus()
  const { profile, loadingProfile, errorProfile } = useContext(UserContext)
  const [mutate, { loading }] = useMutation(UPDATE_NOTIFICATION_TOKEN, {
    onCompleted,
    onError
  })

  const currentTheme = {
    isRTL: i18n.dir() === 'rtl',
    ...theme[themeContext.ThemeValue]
  }
  const { c, scheme, shadow } = useDastras()
  const insets = useSafeAreaInsets()
  const resolvedProfile = useMemo(() => {
    if (!profile) return stableProfileRef.current
    return {
      ...(stableProfileRef.current ?? {}),
      ...profile
    }
  }, [profile])
  const safeOrderNotification = orderNotification ?? resolvedProfile?.isOrderNotification ?? false
  const safeOfferNotification = offerNotification ?? resolvedProfile?.isOfferNotification ?? false

  useEffect(() => {
    if (Platform.OS === 'android') {
      StatusBar.setBackgroundColor(c.surface)
    }
    StatusBar.setBarStyle(scheme === 'dark' ? 'light-content' : 'dark-content')
  }, [])

  useEffect(() => {
    async function Track() {
      await Analytics.track(Analytics.events.NAVIGATE_TO_PROFILE)
    }
    Track()
  }, [])
  useEffect(() => {
    props.navigation.setOptions({
      headerShown: false,
      passChecker: showPass,
      closeIcon: toggleView,
      closeModal: setToggleView,
      modalSetter: setModalVisible,
      passwordButton: setShowPass
    })
    checkPermission()
  }, [props.navigation, showPass, toggleView, themeContext.ThemeValue, selectedLanguage])

  useEffect(() => {
    AppState.addEventListener('change', _handleAppStateChange)
  }, [])

  useEffect(() => {
    if (profile) {
      stableProfileRef.current = {
        ...(stableProfileRef.current ?? {}),
        ...profile
      }
    }
  }, [profile])

  useEffect(() => {
    if (loading) return
    orderNotificationSetter(resolvedProfile?.isOrderNotification ?? false)
    offerNotificationSetter(resolvedProfile?.isOfferNotification ?? false)
  }, [loading, resolvedProfile])

  useEffect(() => {
    if (!lngModalVisible) {
      fetchSelectedLanguage()
    }
  }, [lngModalVisible])

  useEffect(() => {
    return () => {
      setSpinnerLoading(false)
    }
  }, [])

  const _handleAppStateChange = async(nextAppState) => {
    if (nextAppState === 'active') {
      let token = null
      const permission = await getPermission()
      if (permission === 'granted') {
        if (!resolvedProfile?.notificationToken) {
          token = await Notifications.getExpoPushTokenAsync({
            projectId: Constants.expoConfig.extra.eas.projectId
          })
          uploadToken({ variables: { token: token.data } })
        }
        offerNotificationSetter(resolvedProfile?.isOfferNotification)
        orderNotificationSetter(resolvedProfile?.isOrderNotification)
      } else {
        offerNotificationSetter(false)
        orderNotificationSetter(false)
      }
    }
  }

  const fetchSelectedLanguage = async() => {
    const lang = await AsyncStorage.getItem('enatega-language-name')
    const systemLangCode = Localization?.locale?.split('-')[0]

    if (lang) {
      setselectedLanguage(lang)
    } else {
      // Find the language value based on the system language code
      const matchedLanguage = languageTypes.find((langType) => langType.code === systemLangCode)
      // Set to the language value if found, otherwise default to 'English'
      setselectedLanguage(matchedLanguage ? matchedLanguage.value : 'English')
    }
  }

  async function checkPermission() {
    const permission = await getPermission()
    if (permission !== 'granted') {
      offerNotificationSetter(false)
      orderNotificationSetter(false)
    } else {
      offerNotificationSetter(resolvedProfile?.isOfferNotification)
      orderNotificationSetter(resolvedProfile?.isOrderNotification)
    }
  }

  async function getPermission() {
    const { status } = await Notifications.getPermissionsAsync()
    return status
  }

  async function requestPermission() {
    const { status: existingStatus } = await Notifications.getPermissionsAsync()
    let finalStatus = existingStatus

    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync()
      finalStatus = status
    }

    return finalStatus
  }

  function toggleTheme() {
    if (themeContext.ThemeValue === 'Pink') {
      themeContext.dispatch({ type: 'Dark' })
    } else {
      themeContext.dispatch({ type: 'Pink' })
    }
  }

  const onCompletedDeactivate = () => {
    setDeleteModalVisible(false)
    // The auth-gated navigator remounts to guest Discovery once logout clears
    // the token — no manual navigation.
    logout()
      .then(() => {
        FlashMessage({ message: t('accountDeactivated'), duration: 5000 })
      })
      .catch((error) => {
        console.log(error)
      })
  }
  const onErrorDeactivate = (error) => {
    if (error.graphQLErrors) {
      FlashMessage({
        message: error.graphQLErrors[0].message
      })
    } else if (error.networkError) {
      FlashMessage({
        message: error.networkError.result.errors[0].message
      })
    } else {
      FlashMessage({
        message: "Couldn't delete account. Please try again later"
      })
    }
  }

  const [deactivated, { loading: deactivateLoading }] = useMutation(DEACTIVATE, {
    onCompleted: onCompletedDeactivate,
    onError: onErrorDeactivate
  })

  const handleCancel = () => {
    setModalVisible(false)
  }
  const handleLogout = async() => {
    try {
      setSpinnerLoading(true)
      setModalVisible(false)
      await Analytics.track(Analytics.events.USER_LOGGED_OUT)
      await Analytics.identify(null, null)
      // logout() clears the token; the auth-gated navigator remounts itself to
      // the guest Discovery screen. No manual navigation needed (doing both
      // caused the Login-flash -> Discovery -> refresh jank).
      await logout()
      FlashMessage({ message: t('logoutMessage') })
    } catch (error) {
      setSpinnerLoading(false)
      console.error('Error during logout:', error)
    }
  }
  const logoutClick = () => {
    setModalVisible(true)
  }

  async function deactivatewithemail() {
    try {
      await deactivated({
        variables: { isActive: false, email: resolvedProfile?.email }
      })
      setDeleteModalVisible(false)
      await logout()
      FlashMessage({ message: t('accountDeactivated') })
    } catch (error) {
      console.error('Error during deactivation mutation:', error)
    }
  }

  function onCompleted() {
    FlashMessage({
      message: t('notificationStatusUpdated')
    })
  }

  function onError(error) {
    try {
      FlashMessage({
        message: error.networkError.result.errors[0].message
      })
    } catch (err) {}
  }

  async function updateNotificationStatus(notificationCheck) {
    let orderNotify, offerNotify
    if (!Device.isDevice) {
      FlashMessage({
        message: t('notificationNotWork')
      })
      console.log('Device is not available, returning early')
      return
    }

    // Request permission if not granted
    const permission = await requestPermission()

    if (permission !== 'granted') {
      console.log('Permission not granted, opening settings')
      FlashMessage({
        message: t('notificationPermissionDenied') || 'Please enable notifications in Settings'
      })
      Linking.openSettings()
      return
    }

    // Get push token if not available
    if (!resolvedProfile?.notificationToken) {
      try {
        const token = await Notifications.getExpoPushTokenAsync({
          projectId: Constants.expoConfig.extra.eas.projectId
        })
        await uploadToken({ variables: { token: token.data } })
      } catch (error) {
        console.log('Error getting push token:', error)
        FlashMessage({
          message: t('notificationTokenError') || 'Error setting up notifications'
        })
        return
      }
    }

    if (notificationCheck === 'offer') {
      console.log('Updating offer notification')
      offerNotify = !safeOfferNotification
      orderNotify = safeOrderNotification
      offerNotificationSetter(offerNotify)
    }

    if (notificationCheck === 'order') {
      console.log('Updating order notification')
      orderNotify = !safeOrderNotification
      offerNotify = safeOfferNotification
      orderNotificationSetter(orderNotify)
    }

    console.log('Calling mutate with variables:', {
      offerNotification: offerNotify,
      orderNotification: orderNotify
    })
    mutate({
      variables: {
        offerNotification: offerNotify,
        orderNotification: orderNotify
      }
    })
  }

  if (errorProfile) {
    FlashMessage({
      message: t('errorInProfile')
    })
  }

  // Show the full-screen loader ONLY until the profile has loaded the first
  // time. After that, background refetches (e.g. toggling a notification
  // preference) may briefly flip loadingProfile true or return undefined data
  // from the cache-first refetch — but we must never blank the screen again,
  // or all the content below the toggles disappears and flickers back.
  if (resolvedProfile) hasLoadedProfileRef.current = true
  if ((loadingProfile && !hasLoadedProfileRef.current) || spinnerLoading) return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface }}><Spinner /></View>

  if (!connect) return <ErrorView refetchFunctions={[]} />

  const openLegal = (path) => Linking.openURL(`${(process.env.EXPO_PUBLIC_WEBSITE_URL || process.env.EXPO_PUBLIC_API_URL || '')}${path}`)

  return (
    <View style={{ flex: 1, backgroundColor: c.surface, paddingTop: insets.top }}>
      <AppBar title={t('Account')} onBack={() => navigation.goBack()} backLabel={t('dsBack')} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : null} style={{ flex: 1 }}>
        <ScrollView
          contentContainerStyle={[ds.body, { paddingBottom: Math.max(insets.bottom, space[4]) + space[4] }]}
          showsVerticalScrollIndicator={false}
          alwaysBounceVertical={false}
        >
          <View style={ds.group}>
            <InfoRow icon='chat' title={t('email')} detail={resolvedProfile?.email} verified={resolvedProfile?.emailIsVerified} />
            <InfoRow
              icon='phone'
              title={t('phone')}
              detail={resolvedProfile?.phone}
              verified={resolvedProfile?.phoneIsVerified}
              onPress={() => navigation.navigate('PhoneNumber', { prevScreen: 'Account' })}
            />
            <InfoRow
              icon='user'
              title={t('name')}
              detail={resolvedProfile?.name}
              onPress={() => navigation.navigate('EditName', { name: resolvedProfile?.name, phone: resolvedProfile?.phone })}
            />
            <InfoRow icon='document' title={t('language')} detail={selectedLanguage} onPress={() => setLngModalVisible(true)} />
          </View>

          <View style={ds.section}>
            <SectionHead title={t('titleSettings')} />
            <View style={ds.group}>
              <SwitchRow
                title={t('receivePushNotification')}
                value={safeOrderNotification}
                busy={loading && btnText === 'order'}
                onToggle={() => {
                  updateNotificationStatus('order')
                  setBtnText('order')
                }}
              />
              <SwitchRow
                title={t('receiveOfferByEmail')}
                value={safeOfferNotification}
                busy={loading && btnText === 'offer'}
                onToggle={() => {
                  updateNotificationStatus('offer')
                  setBtnText('offer')
                }}
              />
              <SwitchRow title={t('turnOnDarkTheme')} value={themeContext.ThemeValue === 'Dark'} onToggle={toggleTheme} />
            </View>
          </View>

          <View style={ds.section}>
            <SectionHead title={t('legal')} />
            <View style={ds.group}>
              <NavRow icon='document' title={t('serviceTerms')} onPress={() => openLegal('/terms')} />
              <NavRow icon='document' title={t('privacyPolicy')} onPress={() => openLegal('/privacy')} />
            </View>
          </View>

          <View style={[ds.section, ds.group]}>
            <Button variant='danger' block label={t('Logout')} onPress={logoutClick} />
            <Button variant='quiet' block label={t('DeleteAccount')} onPress={() => setDeleteModalVisible(true)} />
          </View>
        </ScrollView>

        <Modal transparent animationType='slide' visible={deleteModalVisible} onRequestClose={() => setDeleteModalVisible(false)}>
          <View style={ds.layout}>
            <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(14,22,51,0.45)' }]} onPress={() => setDeleteModalVisible(false)} />
            <View style={[ds.sheet, { backgroundColor: c.surfaceRaised, paddingBottom: Math.max(insets.bottom, space[4]) }, shadow.float]}>
              <View style={ds.sheetHead}>
                <DText variant='h3' style={{ flex: 1 }}>{t('DeleteConfirmation')}</DText>
                <IconButton icon='close' variant='ghost' label={t('noDelete')} onPress={() => setDeleteModalVisible(false)} />
              </View>
              <DText variant='body' color='inkMuted'>{t('permanentDeleteMessage')}</DText>
              <Button variant='danger' size='lg' block label={t('yesSure')} loading={deactivateLoading} disabled={deactivateLoading} onPress={deactivatewithemail} />
              <Button variant='quiet' size='lg' block label={t('noDelete')} disabled={deactivateLoading} onPress={() => setDeleteModalVisible(false)} />
            </View>
          </View>
        </Modal>

        <LogoutModal visible={modalVisible} onCancel={handleCancel} onLogout={handleLogout} showCrossButton />
        <LanguageModal currentTheme={currentTheme} modalVisible={lngModalVisible} setModalVisible={setLngModalVisible} setselectedLanguage={setselectedLanguage} showCrossButton />
      </KeyboardAvoidingView>
    </View>
  )
}

// Profile field with an optional verified badge; tappable when onPress is given.
function InfoRow({ icon, title, detail, verified, onPress }) {
  const { c } = useDastras()
  const { t } = useTranslation()
  return (
    <Card onPress={onPress} style={ds.row}>
      <View style={[ds.tile, { backgroundColor: c.blueSoft }]}>
        <Icon name={icon} size={22} color={c.blue} />
      </View>
      <View style={{ flex: 1 }}>
        <DText variant='caption' color='inkMuted'>{title}</DText>
        <DText variant='bodyStrong' numberOfLines={1}>{detail || '—'}</DText>
      </View>
      {verified !== undefined && detail ? <StatusPill tone={verified ? 'blue' : 'danger'} label={verified ? t('dsVerified') : t('dsUnverified')} /> : null}
      {onPress ? <Icon name='chevron-right' size={20} color={c.inkMuted} /> : null}
    </Card>
  )
}

function SwitchRow({ title, value, onToggle, busy }) {
  const { c } = useDastras()
  return (
    <Card onPress={onToggle} style={ds.row}>
      <DText variant='bodyStrong' style={{ flex: 1 }}>{title}</DText>
      {busy
        ? <Spinner size='small' />
        : <Switch trackColor={{ false: c.line, true: c.blue }} thumbColor='#ffffff' ios_backgroundColor={c.line} onValueChange={onToggle} value={value} />}
    </Card>
  )
}

const ds = StyleSheet.create({
  body: { padding: space[4] },
  group: { gap: space[2] },
  section: { marginTop: space[6] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3], paddingVertical: space[3] },
  tile: { width: 40, height: 40, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  layout: { flex: 1, justifyContent: 'flex-end' },
  sheet: { padding: space[4], gap: space[3], borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg },
  sheetHead: { flexDirection: 'row', alignItems: 'center', gap: space[2] }
})

export default Account
