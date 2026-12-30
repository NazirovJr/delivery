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
import { getModeHomeRoute } from '../../../mode/navigation'
import { leaveSignIn } from '../../../utils/leaveSignIn'
import { otpErrorText } from '../../../utils/signInFlow'

const SEND_OTP_TO_PHONE = gql`
  ${sendOtpToPhoneNumber}
`
const UPDATEUSER = gql`
  ${updateUser}
`

const WRONG_CODE = { graphQLErrors: [{ extensions: { reason: 'OTP_WRONG' } }] }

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
  const { name, phone, token, signIn } = route?.params || {}
  // Dastras: phone number is the only way to sign in. When nobody is signed
  // in, verifyOtp returns a session for the owner of the number (and creates
  // the account the first time). A real code is always required for that.
  const isPhoneSignIn = !!signIn || (!token && !currentToken)
  const isMobileVerificationSkipped =
    !isPhoneSignIn && !!configuration?.skipMobileVerification
  const isDemoOtpEnabled = !isPhoneSignIn && !!TEST_OTP
  const [otp, setOtp] = useState('')
  const [otpError, setOtpError] = useState(null)
  const isResendRef = useRef(false)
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

  // Shown next to the code field; the field is emptied so the code can be typed again
  const showError = useCallback((error, action) => {
    setOtpError(otpErrorText(error, action))
    if (action === 'verify') setOtp('')
  }, [])

  function onSendError(error) {
    showError(error, 'send')
    setSeconds(0)
  }

  function onCompleted() {
    if (isResendRef.current) FlashMessage({ message: t('dsOtpResent') })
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
      leaveSignIn(navigation, { name: 'EditName', params: { name: '', onboarding: true } })
    } else {
      leaveSignIn(navigation)
    }
  }

  const [sendOTPToPhone, { loading }] = useMutation(SEND_OTP_TO_PHONE, {
    onCompleted,
    onError: onSendError
  })

  const [verifyOTP, { loading: verifying }] = useMutation(VERIFY_OTP)

  const [mutateUser, { loading: updateUserLoading }] = useMutation(UPDATEUSER, {
    onCompleted: onUpdateUserCompleted,
    onError: (error) => showError(error, 'verify')
  })

  // null when the request failed: the reason is already on screen
  const verifyCode = useCallback(async (code) => {
    try {
      const { data } = await verifyOTP({ variables: { otp: code, phone: resolvedPhone } })
      if (!data?.verifyOtp) showError(WRONG_CODE, 'verify')
      return data?.verifyOtp ?? null
    } catch (error) {
      showError(error, 'verify')
      return null
    }
  }, [resolvedPhone, showError, verifyOTP])

  const finishPhoneSignIn = useCallback(async (session) => {
    await setTokenAsync(session.token, session.refreshToken ?? null)
    FlashMessage({ message: t('numberVerified') })
    if (session.isNewUser || !session.name) {
      // Same onboarding step the app uses after a first Apple sign-in.
      leaveSignIn(navigation, { name: 'EditName', params: { name: '', onboarding: true, needsPhone: false } })
    } else {
      leaveSignIn(navigation)
    }
    askPushPermission(PUSH_MOMENT.SIGN_IN)
  }, [askPushPermission, navigation, setTokenAsync, t])

  const onCodeFilled = useCallback(async (otp_code) => {
    setOtpError(null)

    if (isPhoneSignIn) {
      const session = await verifyCode(otp_code)
      if (session?.token) {
        await finishPhoneSignIn(session)
      } else if (session) {
        showError(WRONG_CODE, 'verify')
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

    if (await verifyCode(otp_code)) {
      await mutateUser({
        variables: {
          name: resolvedName,
          phone: resolvedPhone,
          phoneIsVerified: true
        }
      })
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
    showError,
    verifyCode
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
    isResendRef.current = true
    setOtpError(null)
    setOtp('')
    setSeconds(30)
    onSendOTPHandler()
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
    setOtp: (code) => {
      setOtp(code)
      if (code) setOtpError(null)
    },
    otpError,
    phone: resolvedPhone,
    seconds,
    profile,
    loading,
    updateUserLoading,
    verifying,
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
