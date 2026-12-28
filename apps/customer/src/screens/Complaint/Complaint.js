import React, { useLayoutEffect, useState } from 'react'
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { gql, useMutation } from '@apollo/client'
import { useTranslation } from 'react-i18next'
import { fileComplaint } from '../../apollo/mutations'
import { myComplaints } from '../../apollo/queries'
import { FlashMessage } from '../../ui/FlashMessage/FlashMessage'
import { errorText } from '../../utils/errorText'
import useScrollToError from '../../ui/hooks/useScrollToError'
import { FieldError } from '../../components/Checkout/FieldError'
import { AppBar, Button, Chip, ChipRow, DText, Icon, radius, space, type, useDastras } from '../../ui/dastras'

const FILE_COMPLAINT = gql`${fileComplaint}`
const MY_COMPLAINTS = gql`${myComplaints}`
const CATEGORIES = ['RUDE', 'LATE', 'ITEMS', 'MONEY', 'NO_SHOW', 'UNSAFE', 'OTHER']
const MIN_TEXT = 10

// Complaint about an order: who, what happened, free text.
function Complaint({ navigation, route }) {
  const { t } = useTranslation()
  const { c } = useDastras()
  const insets = useSafeAreaInsets()
  const { orderId, hasRider } = route.params
  const targets = ['RESTAURANT', ...(hasRider ? ['RIDER'] : []), 'PLATFORM']
  const [about, setAbout] = useState(null)
  const [category, setCategory] = useState(null)
  const [text, setText] = useState('')
  const [sent, setSent] = useState(false)
  const [tried, setTried] = useState(false)
  const { scrollRef, mark, inputRef, scrollToError } = useScrollToError()

  const [mutate, { loading }] = useMutation(FILE_COMPLAINT, {
    refetchQueries: [{ query: MY_COMPLAINTS, variables: { limit: 50, offset: 0 } }],
    onCompleted: () => setSent(true),
    onError: (error) => FlashMessage({ message: errorText(error, t) })
  })

  useLayoutEffect(() => {
    navigation.setOptions({ headerShown: false })
  }, [navigation])

  // In the order of the screen
  const missing = {
    about: !about && t('cmpAboutError'),
    category: !category && t('cmpCategoryError'),
    text: text.trim().length < MIN_TEXT && t('cmpTextError', { count: MIN_TEXT })
  }
  const errorOf = (key) => (tried ? missing[key] || '' : '')
  const submit = () => {
    const first = Object.keys(missing).find((key) => missing[key])
    if (first) {
      setTried(true)
      scrollToError(first)
      return
    }
    mutate({ variables: { orderId, about, category, text: text.trim() } })
  }

  return (
    <View style={{ flex: 1, backgroundColor: c.surface, paddingTop: insets.top }}>
      <AppBar title={t('cmpTitle')} onBack={() => navigation.goBack()} backLabel={t('dsBack')} />
      {sent ? (
        <View style={ds.done}>
          <View style={[ds.doneIcon, { backgroundColor: c.saffronSoft }]}>
            <Icon name='check' size={36} color={c.saffron} />
          </View>
          <DText variant='h2' style={{ textAlign: 'center' }}>{t('cmpSent')}</DText>
          <Button variant='primary' size='lg' block label={t('cmpDone')} onPress={() => navigation.goBack()} />
        </View>
      ) : (
        <KeyboardAvoidingView behavior='padding' style={{ flex: 1 }}>
          <ScrollView ref={scrollRef} contentContainerStyle={ds.body} keyboardShouldPersistTaps='handled' showsVerticalScrollIndicator={false}>
            <View style={ds.group} onLayout={mark('about')}>
              <DText variant='h3'>{t('cmpAbout')}</DText>
              <ChipRow>
                {targets.map((k) => <Chip key={k} label={t(`cmpAbout_${k}`)} selected={about === k} onPress={() => setAbout(k)} />)}
              </ChipRow>
              <FieldError message={errorOf('about')} />
            </View>
            <View style={ds.group} onLayout={mark('category')}>
              <DText variant='h3'>{t('cmpCategory')}</DText>
              <ChipRow>
                {CATEGORIES.map((k) => <Chip key={k} label={t(`cmpCat_${k}`)} selected={category === k} onPress={() => setCategory(k)} />)}
              </ChipRow>
              <FieldError message={errorOf('category')} />
            </View>
            <View style={ds.group} onLayout={mark('text')}>
              <DText variant='h3'>{t('cmpText')}</DText>
              <TextInput
                ref={inputRef('text')}
                value={text}
                onChangeText={setText}
                placeholder={t('cmpTextHint', { count: MIN_TEXT })}
                placeholderTextColor={c.inkMuted}
                multiline
                maxLength={2000}
                textAlignVertical='top'
                accessibilityLabel={t('cmpText')}
                style={[ds.input, { color: c.ink, backgroundColor: c.surfaceSunken, borderColor: errorOf('text') ? c.danger : c.line }]}
              />
              <FieldError message={errorOf('text')} />
            </View>
          </ScrollView>
          <View style={[ds.footer, { paddingBottom: Math.max(insets.bottom, space[4]) }]}>
            <Button variant='primary' size='lg' block label={t('cmpSubmit')} loading={loading} disabled={loading} onPress={submit} />
          </View>
        </KeyboardAvoidingView>
      )}
    </View>
  )
}

const ds = StyleSheet.create({
  body: { padding: space[4], gap: space[5] },
  group: { gap: space[3] },
  input: { minHeight: 140, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: space[3], paddingVertical: space[3], ...type.body },
  footer: { paddingHorizontal: space[4], paddingTop: space[2] },
  done: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space[5], padding: space[5] },
  doneIcon: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center' }
})

export default Complaint
