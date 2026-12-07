import React, { useState, useContext, useEffect, useRef } from 'react'
import {
  AppState,
  View,
  ScrollView,
  StyleSheet,
  Platform,
  Linking,
  StatusBar
} from 'react-native'
import AsyncStorage from '@react-native-async-storage/async-storage'
import * as Notifications from 'expo-notifications'
import Modal from 'react-native-modal'
import { SafeAreaView } from 'react-native-safe-area-context'
import { profile } from '../../apollo/queries'

import {
  pushToken,
  updateNotificationStatus,
} from '../../apollo/mutations'

import gql from 'graphql-tag'
import { useMutation } from '@apollo/client'
import NavRow from '../../components/Profile/NavRow'
import { AppBar, Button, DText, OptionRow, radius, space, useDastras } from '../../ui/dastras'
import Spinner from '../../components/Spinner/Spinner'
import ThemeContext from '../../ui/ThemeContext/ThemeContext'
import { theme } from '../../utils/themeColors'
import UserContext from '../../context/User'
import { FlashMessage } from '../../ui/FlashMessage/FlashMessage'
import * as Constants from 'expo-constants'
import * as Device from 'expo-device'
import analytics from '../../utils/analytics'
import navigationService from '../../routes/navigationService'
import i18next from '../../../i18next'
import { useTranslation } from 'react-i18next'
import useNetworkStatus from '../../utils/useNetworkStatus'
import ErrorView from '../../components/ErrorView/ErrorView'

const languageTypes = [
  { value: 'Тоҷикӣ', code: 'tg', index: 0 },
  { value: 'Русский', code: 'ru', index: 1 },
  { value: 'English', code: 'en', index: 2 }
]

const PUSH_TOKEN = gql`
  ${pushToken}
`
const UPDATE_NOTIFICATION_TOKEN = gql`
  ${updateNotificationStatus}
`
const PROFILE = gql`
  ${profile}
`

const appVersion = Constants.default.expoConfig.version

function Settings(props) {
  const Analytics = analytics()

  const {
    profile,
    loadingProfile,
    errorProfile,
  } = useContext(UserContext)
  const themeContext = useContext(ThemeContext)
  const currentTheme = theme[themeContext.ThemeValue]

  const { t } = useTranslation()
  const { c } = useDastras()

  const [languageName, languageNameSetter] = useState('English')
  const [orderNotification, orderNotificationSetter] = useState()
  const [offerNotification, offerNotificationSetter] = useState()
  const [modalVisible, modalVisibleSetter] = useState(false)
  const [loadinglang, setLoadingLang] = useState(false)
  const [activeRadio, activeRadioSetter] = useState(languageTypes[0].index)
  const [darkTheme, setDarkTheme] = useState(themeContext.ThemeValue === 'Dark')
  const [btnText, setBtnText] = useState(null)
  const [appState, setAppState] = useState(AppState.currentState)
  const [uploadToken] = useMutation(PUSH_TOKEN)
  const [mutate, { loading }] = useMutation(UPDATE_NOTIFICATION_TOKEN, {
    onCompleted,
    onError,
    refetchQueries: [{ query: PROFILE }]
  })

  useEffect(() => {
    async function Track() {
      await Analytics.track(Analytics.events.NAVIGATE_TO_SETTINGS)
    }
    Track()
  }, [])
  useEffect(() => {
    if (Platform.OS === 'android') {
      StatusBar.setBackgroundColor(currentTheme.menuBar)
    }
    StatusBar.setBarStyle(
      themeContext.ThemeValue === 'Dark' ? 'light-content' : 'dark-content'
    )
  }, [])

  useEffect(() => {
    props?.navigation.setOptions({ headerShown: false })
    selectLanguage()
    checkPermission()
  }, [props?.navigation, languageName, themeContext.ThemeValue])

  const _handleAppStateChange = async nextAppState => {
    if (nextAppState === 'active') {
      let token = null
      const permission = await getPermission()
      if (permission === 'granted') {
        if (!profile.notificationToken) {
          token = await Notifications.getExpoPushTokenAsync({  projectId: Constants.expoConfig.extra.eas.projectId})
          uploadToken({ variables: { token: token.data } })
        }
        offerNotificationSetter(profile.isOfferNotification)
        orderNotificationSetter(profile.isOrderNotification)
      } else {
        offerNotificationSetter(false)
        orderNotificationSetter(false)
      }
    }
    setAppState(nextAppState)
  }

  useEffect(() => {
    AppState.addEventListener('change', _handleAppStateChange)
  }, [])

  async function checkPermission() {
    const permission = await getPermission()
    if (permission !== 'granted') {
      offerNotificationSetter(false)
      orderNotificationSetter(false)
    } else {
      offerNotificationSetter(profile.isOfferNotification)
      orderNotificationSetter(profile.isOrderNotification)
    }
  }

  async function getPermission() {
    const { status } = await Notifications.getPermissionsAsync()
    return status
  }

  function toggleTheme() {
    if (themeContext.ThemeValue === 'Pink') {
      themeContext.dispatch({ type: 'Dark' })
    } else themeContext.dispatch({ type: 'Pink' })
    setDarkTheme(!darkTheme)
  }

  async function selectLanguage() {
    const lang = await AsyncStorage.getItem('enatega-language')
    if (lang) {
      const defLang = languageTypes.findIndex((el) => el.code === lang)
      const langName = languageTypes[defLang].value
      activeRadioSetter(defLang)
      languageNameSetter(langName)
    }
  }

  async function onSelectedLanguage() {
    try {
      // Display loading indicator
      setLoadingLang(true)
      const languageInd = activeRadio
      await AsyncStorage.setItem(
        'enatega-language',
        languageTypes[languageInd].code
      )

      var lang = await AsyncStorage.getItem('enatega-language')
      if (lang) {
        const defLang = languageTypes.findIndex((el) => el.code === lang)
        const langName = languageTypes[defLang].value
        languageNameSetter(langName)
      }
      i18next.changeLanguage(lang)
      modalVisibleSetter(false)
    } catch (error) {
      console.error('Error during language selection:', error)
    } finally {
      setLoadingLang(false)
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
      return
    }

    const permission = await getPermission()
    if (!profile.notificationToken || permission !== 'granted') {
      Linking.openSettings()
    }
    if (notificationCheck === 'offer') {
      offerNotificationSetter(!offerNotification)
      orderNotify = orderNotification
      offerNotify = !offerNotification
    }

    if (notificationCheck === 'order') {
      orderNotificationSetter(!orderNotification)
      orderNotify = !orderNotification
      offerNotify = offerNotification
    }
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
  if (loadingProfile)
    return (
      <Spinner backColor={currentTheme.CustomLoadingBG} spinnerColor={currentTheme.main} />
    )

    const { isConnected:connect,setIsConnected :setConnect} = useNetworkStatus();
    if (!connect) return <ErrorView refetchFunctions={[]} />
  return (
    <SafeAreaView edges={['top', 'bottom', 'left', 'right']} style={{ flex: 1, backgroundColor: c.surface }}>
      <AppBar title={t('titleSettings')} onBack={() => navigationService.goBack()} backLabel={t('dsBack')} />
      <ScrollView contentContainerStyle={ds.body} showsVerticalScrollIndicator={false}>
        <NavRow icon='chat' title={t('language')} value={languageName} onPress={() => modalVisibleSetter(true)} />
        <View style={ds.group}>
          <OptionRow
            multiple
            icon='chat'
            title={t('receivePushNotification')}
            checked={!!orderNotification}
            onPress={() => {
              updateNotificationStatus('order')
              setBtnText('order')
            }}
            trailing={loading && btnText === 'order' ? '…' : undefined}
          />
          <OptionRow
            multiple
            icon='tag'
            title={t('receiveOfferByEmail')}
            checked={!!offerNotification}
            onPress={() => {
              updateNotificationStatus('offer')
              setBtnText('offer')
            }}
            trailing={loading && btnText === 'offer' ? '…' : undefined}
          />
          <OptionRow multiple icon='star' title={t('turnOnDarkTheme')} checked={darkTheme} onPress={() => toggleTheme()} />
        </View>
        <DText variant='caption' color='inkMuted' align='center' style={{ marginTop: space[6] }}>
          Version: {appVersion}
        </DText>
      </ScrollView>

      <Modal
        isVisible={modalVisible}
        onBackdropPress={() => modalVisibleSetter(false)}
        onBackButtonPress={() => modalVisibleSetter(false)}
      >
        <View style={[ds.modal, { backgroundColor: c.surface }]}>
          <DText variant='h2' style={{ marginBottom: space[3] }}>{t('selectLanguage')}</DText>
          <View style={{ gap: space[2] }}>
            {languageTypes.map((item) => (
              <OptionRow key={item.code} title={item.value} checked={activeRadio === item.index} onPress={() => activeRadioSetter(item.index)} />
            ))}
          </View>
          <View style={ds.modalButtons}>
            <Button variant='secondary' label={t('Cancel')} style={{ flex: 1 }} onPress={() => modalVisibleSetter(false)} />
            <Button variant='primary' label={t('Select')} style={{ flex: 1 }} loading={loadinglang} onPress={() => onSelectedLanguage()} />
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  )
}

const ds = StyleSheet.create({
  body: { padding: space[4], paddingBottom: space[10] },
  group: { gap: space[2], marginTop: space[4] },
  modal: { borderRadius: radius.lg, padding: space[5] },
  modalButtons: { flexDirection: 'row', gap: space[2], marginTop: space[5] }
})

export default Settings
