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
import { useAppMode } from '../../../mode/AppModeContext.js'
import { getModeHomeRoute } from '../../../mode/navigation.js'
import { AppBar, Button, DText, radius, space, useDastras } from '../../../ui/dastras'

const UPDATEUSER = gql`
  ${updateUser}
`

const EditName = (props) => {
  const { t } = useTranslation()
  const { c, scheme } = useDastras()
  const { mode } = useAppMode()
  const route = useRoute()
  const { name: initialName = '', onboarding = false, needsPhone = false } = route?.params || {}
  const [name, setName] = useState(initialName)
  const [nameError, setNameError] = useState('')
  const isNameChanged = name.trim() !== initialName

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
      const homeRoute = getModeHomeRoute(mode)
      props.navigation.navigate(homeRoute.name, homeRoute.params)
    } else {
      navigationService.goBack()
    }
  }

  function onError(error) {
    const message = error?.graphQLErrors?.[0]?.message ?? error?.networkError?.result?.errors?.[0]?.message
    if (message) FlashMessage({ message })
  }

  const save = async () => {
    const trimmed = name.trim()
    if (!trimmed) {
      setNameError(t('nameError'))
      return
    }
    setNameError('')
    if (trimmed === initialName) return
    try {
      await mutate({ variables: { name: trimmed } })
    } catch (error) {
      console.error('Mutation error:', error)
    }
  }

  return (
    <SafeAreaView edges={['top', 'bottom', 'left', 'right']} style={{ flex: 1, backgroundColor: c.surface }}>
      <StatusBar backgroundColor={c.surface} barStyle={scheme === 'dark' ? 'light-content' : 'dark-content'} />
      <AppBar title='' onBack={() => navigationService.goBack()} backLabel={t('dsBack')} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={ds.body} keyboardShouldPersistTaps='handled' showsVerticalScrollIndicator={false}>
          <DText variant='h1'>{t('dsNameTitle')}</DText>
          <DText variant='bodyLg' color='inkMuted' style={{ marginTop: space[2] }}>{t('dsNameText')}</DText>
          <View style={[ds.field, { backgroundColor: c.surfaceRaised, borderColor: nameError ? c.danger : c.line }]}>
            <TextInput
              style={[ds.input, { color: c.ink }]}
              placeholder={t('name')}
              placeholderTextColor={c.inkMuted}
              value={name}
              onChangeText={setName}
              autoFocus={onboarding}
              autoCapitalize='words'
              returnKeyType='done'
              onSubmitEditing={save}
              accessibilityLabel={t('name')}
            />
          </View>
          {nameError
            ? <DText variant='caption' color='danger' style={{ marginTop: space[2] }}>{nameError}</DText>
            : null}
        </ScrollView>
        <View style={ds.footer}>
          <Button variant='primary' size='lg' block label={t('saveBtn')} loading={loading} disabled={!isNameChanged || loading} onPress={save} />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const ds = StyleSheet.create({
  body: { padding: space[4], paddingTop: space[2] },
  field: { height: 56, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: space[3], justifyContent: 'center', marginTop: space[6] },
  input: { fontFamily: 'Onest-Medium', fontSize: 18, paddingVertical: 0 },
  footer: { padding: space[4] }
})

export default EditName
