import React, { useContext, useEffect, useLayoutEffect, useRef } from 'react'
import { View, StatusBar, KeyboardAvoidingView, ScrollView, Platform, StyleSheet, useWindowDimensions } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import OTPInputView from '@twotalltotems/react-native-otp-input'
import { useTranslation } from 'react-i18next'
import usePhoneOtp from './usePhoneOtp'
import ConfigurationContext from '../../../context/Configuration'
import { callNumber } from '../../../utils/callNumber'
import { formatE164 } from '../../../utils/phone'
import { AppBar, Button, DText, Spinner, radius, space, useDastras } from '../../../ui/dastras'

function PhoneOtp(props) {
  const {
    otp,
    setOtp,
    otpError,
    phone,
    seconds,
    loading,
    updateUserLoading,
    verifying,
    onCodeFilled,
    resendOtp,
    demoOtp,
    isDemoOtpEnabled
  } = usePhoneOtp()

  const { t } = useTranslation()
  const { c, scheme } = useDastras()
  const { fontScale } = useWindowDimensions()

  useLayoutEffect(() => {
    props?.navigation.setOptions({ headerShown: false })
  }, [props?.navigation])

  const busy = loading || updateUserLoading || verifying
  const configuration = useContext(ConfigurationContext)
  const officePhone = configuration?.officePhone
  const errorText = otpError && (otpError.message ?? t(otpError.key))
  const codeInput = useRef(null)

  // Focus on mount comes before the screen has slid in, and Android then keeps the keyboard closed
  useEffect(() => {
    if (isDemoOtpEnabled) return
    return props?.navigation.addListener('transitionEnd', ({ data }) => {
      if (!data?.closing) codeInput.current?.focusField(0)
    })
  }, [props?.navigation, isDemoOtpEnabled])

  // The field blurs itself once filled; bring the keyboard back for the next try
  useEffect(() => {
    if (otpError && !isDemoOtpEnabled) codeInput.current?.focusField(0)
  }, [otpError])

  // With a large font the pinned footer would hide the code field, so it scrolls with the screen
  const scrollFooter = fontScale >= 1.3
  const footer = !isDemoOtpEnabled
    ? (
      <View style={[ds.footer, scrollFooter && ds.scrolled]}>
        {seconds !== 0
          ? <DText variant='caption' color='inkMuted' align='center' style={{ marginBottom: space[2] }}>{`${t('dsRRetryIn')} 0:${String(seconds).padStart(2, '0')}`}</DText>
          : null}
        <Button variant='secondary' size='lg' block label={t('dsRResend')} disabled={seconds !== 0 || busy} onPress={() => resendOtp()} />
        {officePhone
          ? (
            <>
              <DText variant='caption' color='inkMuted' align='center' style={{ marginTop: space[3] }}>{t('dsOtpNoCode')}</DText>
              <Button variant='ghost' size='md' block label={t('dsOtpCallUs')} onPress={() => callNumber(officePhone)} />
              {configuration?.officeHours
                ? <DText variant='caption' color='inkMuted' align='center'>{configuration.officeHours}</DText>
                : null}
            </>
            )
          : null}
      </View>
      )
    : null

  return (
    <SafeAreaView edges={['top', 'bottom', 'left', 'right']} style={{ flex: 1, backgroundColor: c.surface }}>
      <StatusBar backgroundColor={c.surface} barStyle={scheme === 'dark' ? 'light-content' : 'dark-content'} />
      <AppBar title='' onBack={() => props?.navigation.goBack()} backLabel={t('dsBack')} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={ds.body} keyboardShouldPersistTaps='handled' showsVerticalScrollIndicator={false}>
          <DText variant='h1'>{t('dsOtpTitle')}</DText>
          {phone
            ? (
              <DText variant='bodyLg' color='inkMuted' style={{ marginTop: space[2] }}>
                {t('dsOtpSentTo', { phone: formatE164(phone) })}
              </DText>
              )
            : null}
          <Button variant='ghost' size='sm' label={t('dsOtpChangeNumber')} disabled={busy} onPress={() => props?.navigation.goBack()} style={ds.change} />
          {isDemoOtpEnabled
            ? (
              <DText variant='caption' color='inkMuted' style={{ marginTop: space[2] }}>
                {`Demo login mode is on. We're using test OTP ${demoOtp} and verifying it automatically for you.`}
              </DText>
              )
            : null}
          <View style={{ marginTop: space[6] }}>
            <OTPInputView
              ref={codeInput}
              pinCount={6}
              style={ds.otp}
              codeInputFieldStyle={[ds.box, { backgroundColor: c.surfaceRaised, borderColor: otpError ? c.danger : c.line, color: c.ink }]}
              codeInputHighlightStyle={{ borderColor: c.blue }}
              autoFocusOnLoad={false}
              code={otp}
              onCodeChanged={(code) => setOtp(code)}
              onCodeFilled={(code) => {
                onCodeFilled(code)
              }}
              editable={!isDemoOtpEnabled}
            />
            {errorText ? <DText variant='body' color='danger' accessibilityLiveRegion='polite' style={{ marginTop: space[2] }}>{errorText}</DText> : null}
          </View>
          {busy ? <View style={{ marginTop: space[5] }}><Spinner size='small' /></View> : null}
          {scrollFooter && footer}
        </ScrollView>
        {!scrollFooter && footer}
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const ds = StyleSheet.create({
  body: { padding: space[4], paddingTop: space[2] },
  change: { alignSelf: 'flex-start', marginTop: space[1] },
  otp: { height: 64, width: '100%' },
  box: { width: 48, height: 60, borderWidth: 1, borderRadius: radius.md, fontFamily: 'Onest-Bold', fontSize: 22 },
  footer: { padding: space[4] },
  scrolled: { paddingHorizontal: 0 }
})

export default PhoneOtp
