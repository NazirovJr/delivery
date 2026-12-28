import { ApolloProvider } from '@apollo/client'
import AsyncStorage from '@react-native-async-storage/async-storage'
import 'react-native-get-random-values';
// import 'expo-dev-client'
import * as Font from 'expo-font'
import * as Notifications from 'expo-notifications'
import * as Updates from 'expo-updates'
import React, { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { ActivityIndicator, AppState, BackHandler, Platform, StatusBar, StyleSheet, View, useColorScheme } from 'react-native'
import * as NavigationBar from 'expo-navigation-bar'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import FlashMessage from 'react-native-flash-message'
import 'react-native-gesture-handler'
import useEnvVars from './environment'
import setupApolloClient from './src/apollo/index'
import { MessageComponent } from './src/components/FlashMessage/MessageComponent'
import ReviewModal from './src/components/Review'
import { AuthProvider } from './src/context/Auth'
import { ConfigurationProvider } from './src/context/Configuration'
import { LocationProvider } from './src/context/Location'
import { OrdersProvider } from './src/context/Orders'
import { UserProvider } from './src/context/User'
import AppContainer from './src/routes'
import ThemeContext from './src/ui/ThemeContext/ThemeContext'
import ThemeReducer from './src/ui/ThemeReducer/ThemeReducer'
import { exitAlert } from './src/utils/androidBackButton'
import { NOTIFICATION_TYPES } from './src/utils/enums'
import { theme as Theme } from './src/utils/themeColors'
import AnimatedSplashScreen from './src/components/Splash/AnimatedSplashScreen'
import './i18next'
import LanguageQuestion from './src/components/LanguageQuestion/LanguageQuestion'
import useFirstLanguage from './src/components/LanguageQuestion/useFirstLanguage'
import i18next from 'i18next'
import TextDefault from './src/components/Text/TextDefault/TextDefault'
import { ErrorBoundary } from './src/components/ErrorBoundary'
import SentryInit from './src/components/Sentry/SentryInit'
import SessionExpiredModal from './src/components/SessionExpiredModal/SessionExpiredModal'
import navigationService from './src/routes/navigationService'
import {
  shouldShowSessionExpiredModal,
  subscribeToSessionInvalidation,
  subscribeToSessionExpiredModalDismiss
} from './src/utils/session'
import {
  initializePublicAccessToken,
  stopPublicAccessTokenRefresh
} from './src/services/publicAcccessService'
import LiveActivityService from './src/utils/liveActivityService'
import { registerLiveActivityForegroundHandler } from './src/utils/liveActivityMessaging'
import ModeNotificationRegistration from './src/mode/ModeNotificationRegistration'
import { getGoogleAuthConfigurationErrors } from './src/utils/googleAuthConfig'
import { DastrasThemeProvider, PhotoUriContext, dastrasFonts } from './src/ui/dastras'
import { useCachedMediaUri } from './src/utils/mediaCache'
import { logger } from '@dastras/core'

Notifications.setNotificationHandler({
  handleNotification: async (notification) => {
    return {
      shouldShowAlert: notification?.request?.content?.data?.type !== NOTIFICATION_TYPES.REVIEW_ORDER,
      shouldPlaySound: false,
      shouldSetBadge: false
    }
  }
})

const UPDATE_TIMEOUT_MS = 10000

export default function App() {
  const reviewModalRef = useRef()
  const clientsRef = useRef(new Map())
  const [appIsReady, setAppIsReady] = useState(false)
  const [restoredClient, setRestoredClient] = useState(null)
  const [isThemeReady, setIsThemeReady] = useState(false)
  const [orderId, setOrderId] = useState()
  const [reviewAppState, setReviewAppState] = useState(AppState.currentState)
  const [isUpdating, setIsUpdating] = useState(false)
  const [sessionExpiredVisible, setSessionExpiredVisible] = useState(false)
  // The first launch asks for the language before any screen of the app
  const [askLanguage, languageChosen] = useFirstLanguage()
  const {
    GRAPHQL_URL,
    WS_GRAPHQL_URL,
    PUBLIC_ACCESS_REQUIRED,
    EXPO_CLIENT_ID,
    ANDROID_CLIENT_ID_GOOGLE,
    IOS_CLIENT_ID_GOOGLE
  } = useEnvVars()

  useEffect(() => {
    const invalidFields = getGoogleAuthConfigurationErrors({
      webClientId: EXPO_CLIENT_ID,
      androidClientId: ANDROID_CLIENT_ID_GOOGLE,
      iosClientId: IOS_CLIENT_ID_GOOGLE
    })
    if (invalidFields.length) {
      logger.warn('[GoogleAuth] Invalid or missing client ID fields')
    }
  }, [EXPO_CLIENT_ID, ANDROID_CLIENT_ID_GOOGLE, IOS_CLIENT_ID_GOOGLE])
  const client = useMemo(() => {
    const clientKey = `${GRAPHQL_URL}:${WS_GRAPHQL_URL}:${PUBLIC_ACCESS_REQUIRED}`
    const cachedClient = clientsRef.current.get(clientKey)
    if (cachedClient) return cachedClient

    const nextClient = setupApolloClient({
      GRAPHQL_URL,
      WS_GRAPHQL_URL,
      publicAccessRequired: PUBLIC_ACCESS_REQUIRED
    })
    clientsRef.current.set(clientKey, nextClient)
    return nextClient
  }, [GRAPHQL_URL, PUBLIC_ACCESS_REQUIRED, WS_GRAPHQL_URL])

  // Queries wait for the persisted cache (at most ~1 s), otherwise they would start against an empty one.
  useEffect(() => {
    let alive = true
    client.cacheRestored.then(() => alive && setRestoredClient(client))
    return () => {
      alive = false
    }
  }, [client])

  useEffect(() => () => {
    clientsRef.current.forEach(cachedClient => cachedClient.dispose?.())
    clientsRef.current.clear()
  }, [])

  useEffect(() => {
    LiveActivityService.configure(client, 'MULTI')
    const unsubscribe = registerLiveActivityForegroundHandler()
    LiveActivityService.cleanAppGroupImages(24).catch(() => {})
    return unsubscribe
  }, [client])

  // Fetch/refresh the public (MetricsGeneral) token up front and keep it fresh
  // via a background timer, instead of refreshing only when a request finds it
  // expired. Also refresh when the app returns to the foreground, since RN
  // suspends timers while backgrounded.
  useEffect(() => {
    if (!GRAPHQL_URL || !PUBLIC_ACCESS_REQUIRED) return undefined

    initializePublicAccessToken(GRAPHQL_URL)

    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        initializePublicAccessToken(GRAPHQL_URL)
      }
    })

    return () => {
      subscription.remove()
      stopPublicAccessTokenRefresh(GRAPHQL_URL)
    }
  }, [GRAPHQL_URL, PUBLIC_ACCESS_REQUIRED])

  useEffect(() => {
    const subscription = AppState.addEventListener('change', setReviewAppState)
    return () => subscription.remove()
  }, [])

  // Modalize cannot reliably present while the native app is suspended. Keep
  // the pending order id and open only after the app is active and the modal
  // has received the new order prop.
  useEffect(() => {
    if (!orderId || reviewAppState !== 'active') return undefined

    const frame = requestAnimationFrame(() => reviewModalRef.current?.open())
    return () => cancelAnimationFrame(frame)
  }, [orderId, reviewAppState])

  // Screen keep-awake is now scoped to the active order-tracking screen
  // (see OrderDetail) instead of being on app-wide, which drained battery
  // on every screen (PERF-011).

  // Use the system theme only as the first-install default. A manually selected
  // theme is restored from storage before the splash screen is dismissed.
  const systemTheme = useColorScheme()
  const [theme, themeSetter] = useReducer(ThemeReducer, systemTheme === 'dark' ? 'Dark' : 'Pink')

  // Match the Android system navigation bar to the bottom tab bar
  // (currentTheme.cardBackground) for both light and dark themes, so the two
  // blend seamlessly instead of showing a mismatched bar underneath.
  useEffect(() => {
    if (Platform.OS !== 'android') return
    const navBarColor = Theme[theme].cardBackground
    NavigationBar.setBackgroundColorAsync(navBarColor).catch(() => {})
    NavigationBar.setButtonStyleAsync(theme === 'Dark' ? 'light' : 'dark').catch(
      () => {}
    )
  }, [theme])

  // For Fonts, etc
  useEffect(() => {
    const loadAppData = async () => {
      try {
        const storedTheme = await AsyncStorage.getItem('theme')
        if (storedTheme === 'Dark' || storedTheme === 'Pink') {
          themeSetter({ type: storedTheme })
        }
      } catch (error) {
        logger.warn('Unable to restore the saved theme', error)
      } finally {
        setIsThemeReady(true)
      }

      await Font.loadAsync(dastrasFonts)
      setAppIsReady(true)
    }

    loadAppData()
    const backHandler = BackHandler.addEventListener('hardwareBackPress', exitAlert);


    return () => {
      backHandler.remove()
    }
  }, [])

  useEffect(() => {
    const unsubscribe = subscribeToSessionInvalidation(({ reason }) => {
      if (shouldShowSessionExpiredModal(reason)) {
        setSessionExpiredVisible(true)
      }
    })

    return unsubscribe
  }, [])

  useEffect(() => {
    const unsubscribe = subscribeToSessionExpiredModalDismiss(() => {
      setSessionExpiredVisible(false)
    })

    return unsubscribe
  }, [])

  // For App Update
  useEffect(() => {
    // eslint-disable-next-line no-undef
    if (__DEV__) return
    let timedOut = false
    const timer = setTimeout(() => {
      timedOut = true
      setIsUpdating(false)
    }, UPDATE_TIMEOUT_MS)
    ;(async () => {
      try {
        const { isAvailable } = await Updates.checkForUpdateAsync()
        if (timedOut || !isAvailable) return
        setIsUpdating(true)
        const { isNew } = await Updates.fetchUpdateAsync()
        // After the timeout we stay on the current version; the fetched update applies on the next start
        if (isNew && !timedOut) {
          await Updates.reloadAsync()
        }
      } catch (error) {
        logger.error('error while updating app', error)
      } finally {
        clearTimeout(timer)
        setIsUpdating(false)
      }
    })()
    return () => clearTimeout(timer)
  }, [])

  // For Push Notification
  useEffect(() => {
    const notifSub  = Notifications.addNotificationReceivedListener((notification) => {
      if (notification?.request?.content?.data?.type === NOTIFICATION_TYPES.REVIEW_ORDER) {
        const id = notification?.request?.content?.data?._id
        if (id) {
          setOrderId(id)
        }
      }
    })

    const responseSub = Notifications.addNotificationResponseReceivedListener((response) => {
      const data = response?.notification?.request?.content?.data
      if (data?.type === NOTIFICATION_TYPES.REVIEW_ORDER && data?._id) {
        setOrderId(data._id)
      }
    })
    return () => {
      notifSub.remove()
      responseSub.remove()
    }
  }, [])

  // set modal close
  const onOverlayPress = () => {
    reviewModalRef?.current?.close()
  }

  const handleOrderDelivered = useCallback((order) => {
    if (order?._id) setOrderId(order._id)
  }, [])

  const handleSessionExpiredLogin = () => {
    setSessionExpiredVisible(false)
    navigationService.navigate('CreateAccount')
  }

  if (isUpdating) {
    return (
      <View style={[styles.flex, styles.mainContainer, { backgroundColor: Theme[theme].startColor }]}>
        <TextDefault textColor={Theme[theme].white} bold>
          {i18next.t('appUpdating')}
        </TextDefault>
        <ActivityIndicator size='large' color={Theme[theme].white} />
      </View>
    )
  }

  if (restoredClient !== client) {
    return <View style={[styles.flex, { backgroundColor: Theme[theme].startColor }]} />
  }

  return (
    <ErrorBoundary>
      <GestureHandlerRootView style={styles.flex}>
        <AnimatedSplashScreen
          ready={appIsReady && askLanguage !== null}
          themeReady={isThemeReady}
          themeMode={theme}
        >
          <ApolloProvider client={client}>
            <ThemeContext.Provider
              value={{ ThemeValue: theme, dispatch: themeSetter }}
            >
              <DastrasThemeProvider scheme={theme === 'Dark' ? 'dark' : 'light'}>
              <StatusBar backgroundColor={Theme[theme].menuBar} barStyle={theme === 'Dark' ? 'light-content' : 'dark-content'} />
              {askLanguage && appIsReady && <LanguageQuestion onDone={languageChosen} />}
              {askLanguage === false && (
                <AuthProvider>
                  <ConfigurationProvider>
                    <LocationProvider>
                      <SentryInit />
                      <UserProvider>
                        <ModeNotificationRegistration />
                        <OrdersProvider onOrderDelivered={handleOrderDelivered}>
                          <PhotoUriContext.Provider value={useCachedMediaUri}><AppContainer /></PhotoUriContext.Provider>
                          <ReviewModal ref={reviewModalRef} onOverlayPress={onOverlayPress} onClosed={() => setOrderId(undefined)} theme={Theme[theme]} orderId={orderId} />
                          <SessionExpiredModal
                            visible={sessionExpiredVisible}
                            onLogin={handleSessionExpiredLogin}
                          />
                        </OrdersProvider>
                      </UserProvider>
                    </LocationProvider>
                  </ConfigurationProvider>
                </AuthProvider>
              )}
              <FlashMessage MessageComponent={MessageComponent} />
              </DastrasThemeProvider>
            </ThemeContext.Provider>
          </ApolloProvider>
        </AnimatedSplashScreen>
      </GestureHandlerRootView>
    </ErrorBoundary>
  )
}

const styles = StyleSheet.create({
  flex: {
    flex: 1
  },
  mainContainer: {
    justifyContent: 'center',
    alignItems: 'center'
  }
})
// async function schedulePushNotification() {
//   await Notifications.scheduleNotificationAsync({
//     content: {
//       title: "You've got mail! 📬",
//       body: 'Here is the notification body',
//       data: { type: NOTIFICATION_TYPES.REVIEW_ORDER, _id: '65e068b2150aab288f2b821f' }
//     },
//     trigger: { seconds: 10 }
//   })
// }
