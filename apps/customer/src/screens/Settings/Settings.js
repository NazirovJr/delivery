import React, { useContext, useLayoutEffect, useState } from 'react'
import { Linking, ScrollView, StyleSheet, Switch, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useTranslation } from 'react-i18next'
import Constants from 'expo-constants'
import NavRow from '../../components/Profile/NavRow'
import LanguageModal, { languageTypes } from '../../components/LanguageModalize/LanguageModal'
import { currentLanguage } from '../../../i18next'
import UserContext from '../../context/User'
import ThemeContext from '../../ui/ThemeContext/ThemeContext'
import { AppBar, Card, DText, SectionHead, Spinner, space, useDastras } from '../../ui/dastras'
import { useOrderStatusPush } from './useOrderStatusPush'

const openLegal = (path) =>
  Linking.openURL(`${process.env.EXPO_PUBLIC_WEBSITE_URL || process.env.EXPO_PUBLIC_API_URL || ''}${path}`)

// The only settings screen; works without signing in
function Settings({ navigation }) {
  const { t } = useTranslation()
  const { c } = useDastras()
  const { isLoggedIn } = useContext(UserContext)
  const themeContext = useContext(ThemeContext)
  const [languageOpen, setLanguageOpen] = useState(false)
  const isDark = themeContext.ThemeValue === 'Dark'

  useLayoutEffect(() => {
    navigation.setOptions({ headerShown: false })
  }, [navigation])

  const language = languageTypes.find((item) => item.code === currentLanguage())?.value

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.surface }}>
      <AppBar title={t('titleSettings')} onBack={() => navigation.goBack()} backLabel={t('dsBack')} />
      <ScrollView contentContainerStyle={ds.body} showsVerticalScrollIndicator={false}>
        <View style={ds.group}>
          <NavRow icon='chat' title={t('language')} value={language} onPress={() => setLanguageOpen(true)} />
          {isLoggedIn && <OrderStatusRow />}
          <SwitchRow title={t('turnOnDarkTheme')} value={isDark} onToggle={() => themeContext.dispatch({ type: isDark ? 'Pink' : 'Dark' })} />
        </View>
        <View style={ds.section}>
          <SectionHead title={t('legal')} />
          <View style={ds.group}>
            <NavRow icon='document' title={t('serviceTerms')} onPress={() => openLegal('/terms')} />
            <NavRow icon='document' title={t('privacyPolicy')} onPress={() => openLegal('/privacy')} />
          </View>
        </View>
        <DText variant='caption' color='inkMuted' align='center' style={ds.version}>
          {t('dsAppVersion', { version: Constants.expoConfig?.version })}
        </DText>
      </ScrollView>
      <LanguageModal modalVisible={languageOpen} setModalVisible={setLanguageOpen} showCrossButton />
    </SafeAreaView>
  )
}

function OrderStatusRow() {
  const { t } = useTranslation()
  const { enabled, busy, save } = useOrderStatusPush()
  return <SwitchRow title={t('receivePushNotification')} hint={t('dsOrderStatusHint')} value={enabled} busy={busy} onToggle={() => save(!enabled)} />
}

function SwitchRow({ title, hint, value, onToggle, busy }) {
  const { c } = useDastras()
  return (
    <Card onPress={busy ? undefined : onToggle} style={ds.row}>
      <View style={{ flex: 1 }}>
        <DText variant='bodyStrong'>{title}</DText>
        {hint ? <DText variant='caption' color='inkMuted'>{hint}</DText> : null}
      </View>
      {busy
        ? <Spinner size='small' />
        : <Switch accessibilityLabel={title} trackColor={{ false: c.line, true: c.blue }} thumbColor='#ffffff' ios_backgroundColor={c.line} onValueChange={onToggle} value={value} />}
    </Card>
  )
}

const ds = StyleSheet.create({
  body: { padding: space[4], paddingBottom: space[10] },
  group: { gap: space[2] },
  section: { marginTop: space[6], gap: space[2] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3], paddingVertical: space[3] },
  version: { marginTop: space[6] }
})

export default Settings
