import React, { useLayoutEffect } from 'react'
import { View, StatusBar, KeyboardAvoidingView, ScrollView, Platform, StyleSheet } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import OTPInputView from '@twotalltotems/react-native-otp-input'
import { useTranslation } from 'react-i18next'
import usePhoneOtp from './usePhoneOtp'
import { AppBar, Button, DText, Spinner, radius, space, useDastras } from '../../../ui/dastras'

function PhoneOtp(props) {
  const {
    otp,
    setOtp,
    otpError,
    seconds,
    loading,
    updateUserLoading,
    onCodeFilled,
    resendOtp,
    demoOtp,
    isDemoOtpEnabled
  } = usePhoneOtp()

  const { t } = useTranslation()
  const { c, scheme } = useDastras()

  useLayoutEffect(() => {
    props?.navigation.setOptions({ headerShown: false })
  }, [props?.navigation])

  const busy = loading || updateUserLoading

  return (
    <SafeAreaView edges={['top', 'bottom', 'left', 'right']} style={{ flex: 1, backgroundColor: c.surface }}>
      <StatusBar backgroundColor={c.surface} barStyle={scheme === 'dark' ? 'light-content' : 'dark-content'} />
      <AppBar title='' onBack={() => props?.navigation.goBack()} backLabel={t('dsBack')} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={ds.body} keyboardShouldPersistTaps='handled' showsVerticalScrollIndicator={false}>
          <DText variant='h1'>{t('verifyPhone')}</DText>
          <DText variant='bodyLg' color='inkMuted' style={{ marginTop: space[2] }}>
            {t('enterOtp')}
          </DText>
          {isDemoOtpEnabled
            ? (
              <DText variant='caption' color='inkMuted' style={{ marginTop: space[2] }}>
                {`Demo login mode is on. We're using test OTP ${demoOtp} and verifying it automatically for you.`}
              </DText>
              )
            : null}
          <View style={{ marginTop: space[6] }}>
            <OTPInputView
              pinCount={6}
              style={ds.otp}
              codeInputFieldStyle={[ds.box, { backgroundColor: c.surfaceRaised, borderColor: otpError ? c.danger : c.line, color: c.ink }]}
              codeInputHighlightStyle={{ borderColor: c.blue }}
              autoFocusOnLoad={!isDemoOtpEnabled}
              code={otp}
              onCodeChanged={(code) => setOtp(code)}
              onCodeFilled={(code) => {
                onCodeFilled(code)
              }}
              editable={!isDemoOtpEnabled}
            />
            {otpError ? <DText variant='caption' color='danger' style={{ marginTop: space[2] }}>{t('wrongOtp')}</DText> : null}
          </View>
          {busy ? <View style={{ marginTop: space[5] }}><Spinner size='small' /></View> : null}
        </ScrollView>
        {!isDemoOtpEnabled
          ? (
            <View style={ds.footer}>
              {seconds !== 0
                ? <DText variant='caption' color='inkMuted' align='center' style={{ marginBottom: space[2] }}>{`${t('dsRRetryIn')} ${seconds}s`}</DText>
                : null}
              <Button variant='secondary' size='lg' block label={t('dsRResend')} disabled={seconds !== 0 || busy} onPress={() => resendOtp()} />
            </View>
            )
          : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const ds = StyleSheet.create({
  body: { padding: space[4], paddingTop: space[2] },
  otp: { height: 64, width: '100%' },
  box: { width: 48, height: 60, borderWidth: 1, borderRadius: radius.md, fontFamily: 'Onest-Bold', fontSize: 22 },
  footer: { padding: space[4] }
})

export default PhoneOtp
