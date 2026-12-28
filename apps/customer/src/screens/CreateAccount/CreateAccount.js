import React, { useEffect, useLayoutEffect } from 'react'
import { View, ScrollView, StatusBar, StyleSheet, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTranslation } from 'react-i18next'
import { useCreateAccount } from './useCreateAccount'
import useNetworkStatus from '../../utils/useNetworkStatus'
import ErrorView from '../../components/ErrorView/ErrorView'
import CallUs from '../../components/CallUs/CallUs'
import { dismissSessionExpiredModal } from '../../utils/session'
import { getModeHomeRoute } from '../../mode/navigation'
import { Atlas, Button, DText, StatusPill, Wordmark, radius, space, useDastras } from '../../ui/dastras'

// Welcome / sign-in entry. Social sign-in was dropped; customers use phone + SMS code.
const CreateAccount = (props) => {
  const { navigation } = useCreateAccount()
  const { t } = useTranslation()
  const { c, shadow } = useDastras()
  const insets = useSafeAreaInsets()
  const { height } = useWindowDimensions()
  const embedded = props.embeddedInModeProfileTab

  useLayoutEffect(() => {
    navigation.setOptions({ headerShown: false })
  }, [navigation])

  useEffect(() => {
    dismissSessionExpiredModal()
  }, [])

  const { isConnected: connect } = useNetworkStatus()
  if (!connect) return <ErrorView refetchFunctions={[]} />

  return (
    <View style={{ flex: 1, backgroundColor: c.surface }}>
      <StatusBar backgroundColor='transparent' translucent barStyle='dark-content' />
      <View style={[ds.hero, { backgroundColor: c.navy, paddingTop: embedded ? 0 : insets.top }]}>
        <Atlas kind='abr' scale={1.3} height={height * 0.6} style={StyleSheet.absoluteFill} />
        <View style={[ds.plaque, shadow.float, { backgroundColor: c.navy }]}>
          <Wordmark size='lg' tone='saffron' />
          <DText variant='label' style={{ color: c.onNavy, marginTop: space[1] }}>{t('dsRTrust')}</DText>
        </View>
      </View>
      {/* Scrolls when a large font does not fit under the picture */}
      <ScrollView style={[ds.sheet, { backgroundColor: c.surface }]} contentContainerStyle={[ds.sheetContent, { paddingBottom: space[5] + (embedded ? 0 : insets.bottom) }]}>
        <DText variant='h1'>{t('dsRWelcomeTitle')}</DText>
        <DText variant='bodyLg' color='inkMuted' style={{ marginTop: space[2] }}>{t('dsRWelcomeText')}</DText>
        <View style={ds.pills}>
          <StatusPill tone='blue' icon='clock' label={t('dsRPillTime')} />
          <StatusPill tone='blue' icon='cash' label={t('dsCashCourier')} />
        </View>
        <View style={{ marginTop: 'auto', gap: space[2] }}>
          <Button variant='primary' size='lg' block label={t('dsRSignInPhone')} onPress={() => navigation.navigate('PhoneNumber', { signIn: true })} />
          <Button variant='ghost' block label={t('dsRBrowse')} onPress={() => navigation.navigate({ ...getModeHomeRoute(), pop: true })} />
          {embedded && <CallUs />}
        </View>
      </ScrollView>
    </View>
  )
}

const ds = StyleSheet.create({
  hero: { height: '60%', minHeight: 120, flexShrink: 100, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  plaque: { borderRadius: radius.lg, paddingVertical: space[4], paddingHorizontal: space[6], alignItems: 'center' },
  sheet: { flexGrow: 1, flexShrink: 1, marginTop: -space[8], borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl },
  sheetContent: { flexGrow: 1, padding: space[5], paddingTop: space[8] },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2], marginTop: space[4] }
})

export default CreateAccount
