import React, { useLayoutEffect, useState } from 'react'
import { View, TextInput, KeyboardAvoidingView, ScrollView, Platform, StatusBar, StyleSheet } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useTranslation } from 'react-i18next'
import { updateUser } from '../../../apollo/mutations.js'
import gql from 'graphql-tag'
import { useMutation } from '@apollo/client'
import { useRoute } from '@react-navigation/native'
import navigationService from '../../../routes/navigationService.js'
import { FlashMessage } from '../../../ui/FlashMessage/FlashMessage.js'
import { errorText } from '../../../utils/errorText'
import useScrollToError from '../../../ui/hooks/useScrollToError'
import { FieldError } from '../../Checkout/FieldError'
import { leaveSignIn } from '../../../utils/leaveSignIn.js'
import { AppBar, Button, DText, radius, space, useDastras } from '../../../ui/dastras'
import { logger } from '@dastras/core'

const UPDATEUSER = gql`
  ${updateUser}
`

const EditName = (props) => {
  const { t } = useTranslation()
  const { c, scheme } = useDastras()
  const route = useRoute()
  const { name: initialName = '', onboarding = false, needsPhone = false } = route?.params || {}
  const [name, setName] = useState(initialName)
  const [nameError, setNameError] = useState('')
  const { scrollRef, inputRef, scrollToError } = useScrollToError()

  const [mutate, { loading }] = useMutation(UPDATEUSER, {
    onCompleted,
    onError,
    refetchQueries: ['Profile'],
    awaitRefetchQueries: true
  })

  useLayoutEffect(() => {
    props?.navigation.setOptions({ headerShown: false })
  }, [props?.navigation])

  function onCompleted({ updateUser }) {
    if (!updateUser) return
    FlashMessage({ message: t('userInfoUpdated') })
    if (onboarding && needsPhone) {
      props.navigation.replace('PhoneNumber', { name: name.trim() })
    } else if (onboarding) {
      leaveSignIn(props.navigation)
    } else {
      navigationService.goBack()
    }
  }

  function onError(error) {
    FlashMessage({ message: errorText(error, t) })
  }

  const save = async () => {
    const trimmed = name.trim()
    if (!trimmed) {
      setNameError(t('nameError'))
      scrollToError('name')
      return
    }
    setNameError('')
    // Nothing to save
    if (trimmed === initialName) {
      if (onboarding) leaveSignIn(props.navigation)
      else navigationService.goBack()
      return
    }
    try {
      await mutate({ variables: { name: trimmed } })
    } catch (error) {
      logger.error('Mutation error', error)
    }
  }

  return (
    <SafeAreaView edges={['top', 'bottom', 'left', 'right']} style={{ flex: 1, backgroundColor: c.surface }}>
      <StatusBar backgroundColor={c.surface} barStyle={scheme === 'dark' ? 'light-content' : 'dark-content'} />
      <AppBar title='' onBack={() => navigationService.goBack()} backLabel={t('dsBack')} />
      <KeyboardAvoidingView behavior='padding' style={{ flex: 1 }}>
        <ScrollView ref={scrollRef} contentContainerStyle={ds.body} keyboardShouldPersistTaps='handled' showsVerticalScrollIndicator={false}>
          <DText variant='h1'>{t('dsNameTitle')}</DText>
          <DText variant='bodyLg' color='inkMuted' style={{ marginTop: space[2] }}>{t('dsNameText')}</DText>
          <View style={[ds.field, { backgroundColor: c.surfaceRaised, borderColor: nameError ? c.danger : c.line }]}>
            <TextInput
              ref={inputRef('name')}
              style={[ds.input, { color: c.ink }]}
              placeholder={t('name')}
              placeholderTextColor={c.inkMuted}
              value={name}
              onChangeText={(value) => { setName(value); setNameError('') }}
              autoFocus={onboarding}
              autoCapitalize='words'
              returnKeyType='done'
              onSubmitEditing={save}
              accessibilityLabel={t('name')}
            />
          </View>
          <View style={{ marginTop: space[2] }}><FieldError message={nameError} /></View>
        </ScrollView>
        <View style={ds.footer}>
          <Button variant='primary' size='lg' block label={t('saveBtn')} loading={loading} disabled={loading} onPress={save} />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const ds = StyleSheet.create({
  body: { padding: space[4], paddingTop: space[2] },
  field: { minHeight: 56, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: space[3], justifyContent: 'center', marginTop: space[6] },
  input: { fontFamily: 'Onest-Medium', fontSize: 18, paddingVertical: 0 },
  footer: { padding: space[4] }
})

export default EditName
