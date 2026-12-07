import React, { useLayoutEffect } from 'react'
import { View, KeyboardAvoidingView, ScrollView, Platform, TextInput, StatusBar, StyleSheet } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useTranslation } from 'react-i18next'
import { useLogin } from './useLogin'
import useNetworkStatus from '../../utils/useNetworkStatus'
import ErrorView from '../../components/ErrorView/ErrorView'
import { AppBar, Button, DText, radius, space, useDastras } from '../../ui/dastras'

function Login(props) {
  const { email, password, setPassword, emailError, passwordError, registeredEmail, loading, loginLoading, loginAction, showPassword, setShowPassword, checkEmailExist, emailRef, handleSetEmail } = useLogin()
  const { t } = useTranslation()
  const { c, scheme } = useDastras()

  useLayoutEffect(() => {
    props?.navigation.setOptions({ headerShown: false })
  }, [props?.navigation])

  const { isConnected: connect } = useNetworkStatus()
  if (!connect) return <ErrorView />

  const input = (err) => [ds.input, { backgroundColor: c.surfaceRaised, color: c.ink, borderColor: err ? c.danger : c.line }]

  return (
    <SafeAreaView edges={['top', 'bottom', 'left', 'right']} style={{ flex: 1, backgroundColor: c.surface }}>
      <StatusBar backgroundColor={c.surface} barStyle={scheme === 'dark' ? 'light-content' : 'dark-content'} />
      <AppBar title='' onBack={() => props?.navigation.goBack()} backLabel={t('dsBack')} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={ds.body} keyboardShouldPersistTaps='handled' showsVerticalScrollIndicator={false}>
          <DText variant='h1'>{registeredEmail ? t('yourEmailPassword') : t('yourEmail')}</DText>
          <DText variant='bodyLg' color='inkMuted' style={{ marginTop: space[2] }}>
            {registeredEmail ? t('emailExists') : t('checkAccount')}
          </DText>
          <View style={{ marginTop: space[6] }}>
            {!registeredEmail
              ? (
                <>
                  <TextInput
                    placeholder={t('email')}
                    style={input(emailError !== null)}
                    placeholderTextColor={c.inkMuted}
                    autoCapitalize='none'
                    keyboardType='email-address'
                    value={email}
                    onChangeText={(e) => handleSetEmail(e.toLowerCase().trim())}
                  />
                  {emailError !== null ? <DText variant='caption' color='danger' style={ds.error}>{emailError}</DText> : null}
                </>
                )
              : (
                <>
                  <TextInput
                    secureTextEntry={showPassword}
                    placeholder={t('password')}
                    style={input(passwordError !== null)}
                    placeholderTextColor={c.inkMuted}
                    value={password}
                    onChangeText={(e) => setPassword(e)}
                  />
                  {passwordError !== null ? <DText variant='caption' color='danger' style={ds.error}>{passwordError}</DText> : null}
                  <View style={ds.links}>
                    <Button variant='ghost' size='sm' label={showPassword ? t('dsRShow') : t('dsRHide')} onPress={() => setShowPassword(!showPassword)} />
                    <Button variant='ghost' size='sm' label={t('forgotPassword')} onPress={() => props?.navigation.navigate('ForgotPassword', { email: emailRef.current })} />
                  </View>
                </>
                )}
          </View>
        </ScrollView>
        <View style={ds.footer}>
          <Button
            variant='primary'
            size='lg'
            block
            loading={loading || loginLoading}
            label={registeredEmail ? t('loginBtn') : t('continueBtn')}
            onPress={() => (registeredEmail ? loginAction(emailRef.current, password) : checkEmailExist())}
          />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const ds = StyleSheet.create({
  body: { padding: space[4], paddingTop: space[2] },
  input: { height: 56, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: space[4], fontFamily: 'Onest-Medium', fontSize: 17 },
  error: { marginTop: space[2] },
  links: { flexDirection: 'row', justifyContent: 'space-between', marginTop: space[2] },
  footer: { padding: space[4] }
})

export default Login
