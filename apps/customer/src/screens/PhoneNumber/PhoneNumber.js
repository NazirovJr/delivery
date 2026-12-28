import React, { useLayoutEffect } from 'react'
import { View, KeyboardAvoidingView, ScrollView, Platform, ActivityIndicator, StatusBar, StyleSheet } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import CountryPicker, { DARK_THEME } from 'react-native-country-picker-modal'
import { useTranslation } from 'react-i18next'
import usePhoneNumber from './usePhoneNumber'
import PhoneNumberInput from '../../components/PhoneNumberInput'
import useScrollToError from '../../ui/hooks/useScrollToError'
import { FieldError } from '../../components/Checkout/FieldError'
import { AppBar, Button, DText, radius, space, useDastras } from '../../ui/dastras'

function PhoneNumber(props) {
  const { phone, setPhone, phoneError, country, countryCode, registerAction, onCountrySelect, themeContext, loading, setPhoneError, isCountryLoading } = usePhoneNumber()
  const { t } = useTranslation()
  const { c, scheme } = useDastras()
  const { inputRef, scrollToError } = useScrollToError()

  useLayoutEffect(() => {
    props?.navigation.setOptions({ headerShown: false })
  }, [props?.navigation])

  const field = [ds.field, { backgroundColor: c.surfaceRaised, borderColor: phoneError ? c.danger : c.line }]

  return (
    <SafeAreaView edges={['top', 'bottom', 'left', 'right']} style={{ flex: 1, backgroundColor: c.surface }}>
      <StatusBar backgroundColor={c.surface} barStyle={scheme === 'dark' ? 'light-content' : 'dark-content'} />
      <AppBar title='' onBack={() => props?.navigation.goBack()} backLabel={t('dsBack')} />
      <KeyboardAvoidingView behavior='padding' style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={ds.body} keyboardShouldPersistTaps='handled' showsVerticalScrollIndicator={false}>
          <DText variant='h1'>{t('yourPhoneNumber')}</DText>
          <DText variant='bodyLg' color='inkMuted' style={{ marginTop: space[2] }}>
            {t('secureAccountWithPhone')}
          </DText>
          <View style={[ds.row, { marginTop: space[6] }]}>
            <View style={[field, ds.country]}>
              {isCountryLoading
                ? <ActivityIndicator size='small' color={c.blue} />
                : (
                  <>
                    <CountryPicker
                      countryCode={countryCode}
                      onSelect={(item) => onCountrySelect(item)}
                      theme={themeContext.ThemeValue === 'Dark' ? DARK_THEME : undefined}
                      withAlphaFilter
                      withFilter
                      flatListProps={{
                        ListEmptyComponent: (
                          <View style={{ paddingVertical: space[5], alignItems: 'center' }}>
                            <DText>{t('noResults') || 'No Results Found'}</DText>
                          </View>
                        )
                      }}
                    />
                    <DText variant='bodyStrong'>+{country?.callingCode[0]}</DText>
                  </>
                  )}
            </View>
            <View style={[field, { flex: 1 }]}>
              <PhoneNumberInput
                ref={inputRef('phone')}
                setError={setPhoneError}
                placeholder={t('phoneNumber')}
                placeholderTextColor={c.inkMuted}
                style={[ds.input, { color: c.ink }]}
                region={country?.cca2}
                countryCode={country?.callingCode[0]}
                value={phone}
                onChange={(e) => setPhone(e)}
              />
            </View>
          </View>
          <View style={{ marginTop: space[2] }}><FieldError message={phoneError} /></View>
        </ScrollView>
        <View style={ds.footer}>
          <Button variant='primary' size='lg' block label={t('textWithCodeBtn')} loading={loading} onPress={() => { if (registerAction() === false) scrollToError('phone') }} />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const ds = StyleSheet.create({
  body: { padding: space[4], paddingTop: space[2] },
  row: { flexDirection: 'row', gap: space[2] },
  field: { minHeight: 56, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: space[3], flexDirection: 'row', alignItems: 'center', gap: space[1] },
  country: { minWidth: 104, justifyContent: 'center' },
  input: { flex: 1, fontFamily: 'Onest-Medium', fontSize: 20, paddingVertical: 0 },
  footer: { padding: space[4] }
})

export default PhoneNumber
