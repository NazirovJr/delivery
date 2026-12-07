import React, { useEffect, useLayoutEffect, useState } from 'react'
import { View, StatusBar, Platform, FlatList, StyleSheet } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useFocusEffect } from '@react-navigation/native'
import { useTranslation } from 'react-i18next'
import Analytics from '../../utils/analytics'
import useNetworkStatus from '../../utils/useNetworkStatus'
import ErrorView from '../../components/ErrorView/ErrorView'
import { AppBar, Card, DText, Icon, space, useDastras } from '../../ui/dastras'

const FAQs = [
  { id: 1, heading: 'faq1', description: 'faq1Description' },
  { id: 2, heading: 'faq2', description: 'faq2Description' },
  { id: 3, heading: 'faq3', description: 'faq3Description' },
  { id: 4, heading: 'faq4', description: 'faq4Description' },
  { id: 5, heading: 'faq5', description: 'faq5Description' },
  { id: 6, heading: 'faq6', description: 'faq6Description' },
  { id: 7, heading: 'faq7', description: 'faq7Description' }
]

function FaqItem({ heading, children }) {
  const { c } = useDastras()
  const [open, setOpen] = useState(false)
  return (
    <Card onPress={() => setOpen((v) => !v)} style={ds.faq}>
      <View style={ds.faqHead}>
        <DText variant='bodyStrong' style={{ flex: 1 }}>{heading}</DText>
        <Icon name={open ? 'chevron-down' : 'chevron-right'} size={20} color={c.inkMuted} />
      </View>
      {open ? <DText variant='body' color='inkMuted' style={ds.faqBody}>{children}</DText> : null}
    </Card>
  )
}

const Help = (props) => {
  const { t } = useTranslation()
  const { c, scheme } = useDastras()
  const insets = useSafeAreaInsets()

  useFocusEffect(() => {
    if (Platform.OS === 'android') StatusBar.setBackgroundColor(c.surface)
    StatusBar.setBarStyle(scheme === 'dark' ? 'light-content' : 'dark-content')
  })

  useEffect(() => {
    async function Track() {
      try {
        await Analytics.track('NAVIGATE_TO_FAQS')
      } catch (err) {
        // ignore analytics failure
      }
    }
    Track()
  }, [])

  useLayoutEffect(() => {
    props?.navigation.setOptions({ headerShown: false })
  }, [props?.navigation])

  const { isConnected: connect } = useNetworkStatus()
  if (!connect) return <ErrorView refetchFunctions={[]} />

  return (
    <View style={{ flex: 1, backgroundColor: c.surface, paddingTop: insets.top }}>
      <AppBar title={t('titleFAQ')} onBack={() => props.navigation.goBack()} backLabel={t('dsBack')} />
      <FlatList
        data={FAQs}
        keyExtractor={(item) => `Faq-${item.id}`}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[ds.list, { paddingBottom: Math.max(insets.bottom, space[4]) }]}
        renderItem={({ item }) => (
          <FaqItem heading={t(item.heading)}>{t(item.description)}</FaqItem>
        )}
      />
    </View>
  )
}

const ds = StyleSheet.create({
  list: { padding: space[4], gap: space[2] },
  faq: { gap: space[2] },
  faqHead: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  faqBody: { paddingTop: space[1] }
})

export default Help
