import { useState, useContext, useEffect, useRef, useCallback } from 'react'
import { sendOtpToPhoneNumber, updateUser, VERIFY_OTP } from '../../../apollo/mutations'
import gql from 'graphql-tag'
import { useMutation } from '@apollo/client'
import ThemeContext from '../../../ui/ThemeContext/ThemeContext'
import { theme } from '../../../utils/themeColors'
import { FlashMessage } from '../../../ui/FlashMessage/FlashMessage'
import UserContext from '../../../context/User'
import { useNavigation, useRoute } from '@react-navigation/native'
import AuthContext from '../../../context/Auth'
import { PUSH_MOMENT, usePushPermission } from '../../../mode/usePushPermission'

import useEnvVars from '../../../../environment'

import { useTranslation } from 'react-i18next'
import ConfigurationContext from '../../../context/Configuration'
import {
  getModeHomeRoute,
  getModeProfileRoute,
  getModeProfileTabRoute
} from '../../../mode/navigation'

const SEND_OTP_TO_PHONE = gql`
  ${sendOtpToPhoneNumber}
`
const UPDATEUSER = gql`
  ${updateUser}
`

const usePhoneOtp = () => {
  const { TEST_OTP } = useEnvVars()
  const autoSubmittedRef = useRef(false)
  const demoOtp = TEST_OTP || '111111'
  const { t } = useTranslation()
  const navigation = useNavigation()
  const configuration = useContext(ConfigurationContext)
  const route = useRoute()
  const askPushPermission = usePushPermission()
  const { setTokenAsync, token: currentToken } = useContext(AuthContext)
  const { name, phone, screen, token, prevScreen, signIn } = route?.params || {}
  // Dastras: phone number is the only way to sign in. When nobody is signed
  // in, verifyOtp returns a session for the owner of the number (and creates
  // the account the first time). A real code is always required for that.
  const isPhoneSignIn = !!signIn || (!token && !currentToken)
  const isMobileVerificationSkipped =
    !isPhoneSignIn && !!configuration?.skipMobileVerification
  const isDemoOtpEnabled = !isPhoneSignIn && !!TEST_OTP
  const [otp, setOtp] = useState('')
  const [otpError, setOtpError] = useState(false)
  const [authReady, setAuthReady] = useState(false)
  const { profile, loadingProfile } = useContext(UserContext)
  const themeContext = useContext(ThemeContext)
  const currentTheme = theme[themeContext.ThemeValue]
  const [seconds, setSeconds] = useState(30)
  const resolvedName = name ?? profile?.name ?? ''
  const resolvedPhone = phone ?? profile?.phone ?? ''

  useEffect(() => {
    let isMounted = true

    if (!token) {
      setAuthReady(true)
      return
    }

    ;(async () => {
      await setTokenAsync(token)
      if (isMounted) setAuthReady(true)
    })()

    return () => {
      isMounted = false
    }
  }, [setTokenAsync, token])

  function onError(error) {
    if (error.networkError) {
      // networkError.result is null on raw connectivity failures — guard the
      // chain and fall back to a friendly message instead of crashing (QUAL-004).
      FlashMessage({
        message:
          error.networkError?.result?.errors?.[0]?.message ?? t('networkError')
      })
    } else if (error.graphQLErrors) {
      FlashMessage({
        message: error.graphQLErrors[0].message
      })
    }
  }

  function onCompleted(data) {
    FlashMessage({
      message: t('otpSentToPhone')
    })
  }

  function onUpdateUserError(error) {
    if (error.networkError) {
      FlashMessage({
        message:
          error.networkError?.result?.errors?.[0]?.message ?? t('networkError')
      })
    } else if (error.graphQLErrors) {
      FlashMessage({
        message: error.graphQLErrors[0].message
      })
    }
  }

  async function onUpdateUserCompleted(data) {
    if (token) {
      await setTokenAsync(token)
    }

    FlashMessage({
      message: t('numberVerified')
    })
    if (token) {
      navigation.reset({
        index: 0,
        routes: [
          getModeHomeRoute()
        ]
      })
    } else if (!profile?.name) {
      const profileRoute = getModeProfileRoute({ editName: true })
      navigation.navigate(profileRoute.name, profileRoute.params)
    } else if (screen === 'Checkout') {
      navigation.navigate({ name: 'Checkout', pop: true })
    } else if (prevScreen === 'Account') {
      const profileTabRoute = getModeProfileTabRoute()
      navigation.navigate(profileTabRoute.name, profileTabRoute.params)
    } else if (prevScreen) {
      navigation.navigate({ name: prevScreen, pop: true })
    } else {
      navigation.navigate({
        ...getModeHomeRoute(),
        merge: true
      })
    }
  }

  const [sendOTPToPhone, { loading }] = useMutation(SEND_OTP_TO_PHONE, {
    onCompleted,
    onError
  })

  const [verifyOTP] = useMutation(VERIFY_OTP, {
    onError
  })

  const [mutateUser, { loading: updateUserLoading }] = useMutation(UPDATEUSER, {
    onCompleted: onUpdateUserCompleted,
    onError: onUpdateUserError
  })

  const finishPhoneSignIn = useCallback(async (session) => {
    await setTokenAsync(session.token, session.refreshToken ?? null)
    FlashMessage({ message: t('numberVerified') })
    if (session.isNewUser || !session.name) {
      // Same onboarding step the app uses after a first Apple sign-in.
      navigation.navigate('EditName', { name: '', onboarding: true, needsPhone: false })
    } else if (screen === 'Checkout') {
      navigation.navigate({ name: 'Checkout', pop: true })
    } else {
      navigation.reset({ index: 0, routes: [getModeHomeRoute()] })
    }
    askPushPermission(PUSH_MOMENT.SIGN_IN)
  }, [askPushPermission, navigation, screen, setTokenAsync, t])

  const onCodeFilled = useCallback(async (otp_code) => {
    if (isPhoneSignIn) {
      const { data } = await verifyOTP({
        variables: { otp: otp_code, phone: resolvedPhone }
      })
      if (data?.verifyOtp?.token) {
        await finishPhoneSignIn(data.verifyOtp)
      } else {
        setOtpError(true)
      }
      return
    }

    if (token && !authReady) {
      await setTokenAsync(token)
      setAuthReady(true)
    }

    if (isMobileVerificationSkipped) {
      await mutateUser({
        variables: {
          name: resolvedName,
          phone: resolvedPhone,
          phoneIsVerified: true
        }
      })
      return
    }

    const { data } = await verifyOTP({
      variables: {
        otp: otp_code,
        phone: resolvedPhone
      }
    })

    if (data?.verifyOtp) {
      await mutateUser({
        variables: {
          name: resolvedName,
          phone: resolvedPhone,
          phoneIsVerified: true
        }
      })
    } else {
      setOtpError(true)
    }
  }, [
    authReady,
    finishPhoneSignIn,
    isPhoneSignIn,
    isMobileVerificationSkipped,
    mutateUser,
    resolvedName,
    resolvedPhone,
    setTokenAsync,
    token,
    verifyOTP
  ])

  const onSendOTPHandler = () => {
    try {
      if (!phone && !profile?.phone) {
        FlashMessage({
          message: t('mobileErr1')
        })
        return
      }

      sendOTPToPhone({ variables: { phone: phone ?? profile?.phone } })
    } catch (err) {
      FlashMessage({
        message: t('somethingWentWrong')
      })
    }
  }

  const resendOtp = () => {
    onSendOTPHandler()
    setSeconds(30)
  }

  useEffect(() => {
    // Depend on [seconds] so the interval is recreated per tick instead of on
    // every render — otherwise the countdown resets continuously and the resend
    // button never re-enables (PERF-003 / QUAL-005).
    const myInterval = setInterval(() => {
      if (seconds > 0) {
        setSeconds(seconds - 1)
      }
      if (seconds === 0) {
        clearInterval(myInterval)
      }
    }, 1000)
    return () => {
      clearInterval(myInterval)
    }
  }, [seconds])

  useEffect(() => {
    if (!configuration) return
    if (!isMobileVerificationSkipped && !isDemoOtpEnabled) {
      onSendOTPHandler()
    }
  }, [configuration, phone])

  useEffect(() => {
    if (!configuration) return
    if ((isMobileVerificationSkipped || isDemoOtpEnabled) && !autoSubmittedRef.current) {
      autoSubmittedRef.current = true
      setOtp(demoOtp)
      void onCodeFilled(demoOtp)
    }
  }, [authReady, configuration, demoOtp, isDemoOtpEnabled, onCodeFilled])

  return {
    otp,
    setOtp,
    otpError,
    seconds,
    profile,
    loading,
    updateUserLoading,
    onCodeFilled,
    resendOtp,
    currentTheme,
    themeContext,
    loadingProfile,
    demoOtp,
    isDemoOtpEnabled: isMobileVerificationSkipped || isDemoOtpEnabled
  }
}

export default usePhoneOtp
