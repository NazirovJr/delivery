import React, { useState, useRef, useContext, useEffect, useMemo } from 'react'
import { View, KeyboardAvoidingView, Platform, StatusBar, Modal, Pressable, ScrollView, StyleSheet } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useMutation } from '@apollo/client'
import gql from 'graphql-tag'
import { Deactivate } from '../../apollo/mutations'
import UserContext from '../../context/User'
import { FlashMessage } from '../../ui/FlashMessage/FlashMessage'
import { errorText } from '../../utils/errorText'
import { useNavigation } from '@react-navigation/native'
import analytics from '../../utils/analytics'
import { useTranslation } from 'react-i18next'
import LogoutModal from '../../components/Sidebar/LogoutModal/LogoutModal'

import { AppBar, Button, Card, DText, Icon, IconButton, Spinner, StatusPill, radius, space, useDastras } from '../../ui/dastras'
import { logger } from '@dastras/core'

const DEACTIVATE = gql`
  ${Deactivate}
`

function Account(props) {
  const Analytics = analytics()
  const navigation = useNavigation()
  const { t } = useTranslation()
  const [modalVisible, setModalVisible] = useState(false)
  const [deleteModalVisible, setDeleteModalVisible] = useState(false)
  const [deleteError, setDeleteError] = useState(null)
  const [spinnerLoading, setSpinnerLoading] = useState(false)
  // Once the profile has rendered once, we never blank the screen for a
  // background refetch again (prevents the toggle-triggered content flicker).
  const hasLoadedProfileRef = useRef(false)
  const stableProfileRef = useRef(null)

  const { logout } = useContext(UserContext)
  const { profile, loadingProfile, errorProfile } = useContext(UserContext)
  const { c, scheme, shadow } = useDastras()
  const insets = useSafeAreaInsets()
  const resolvedProfile = useMemo(() => {
    if (!profile) return stableProfileRef.current
    return {
      ...(stableProfileRef.current ?? {}),
      ...profile
    }
  }, [profile])
  useEffect(() => {
    if (Platform.OS === 'android') {
      StatusBar.setBackgroundColor(c.surface)
    }
    StatusBar.setBarStyle(scheme === 'dark' ? 'light-content' : 'dark-content')
  }, [])

  useEffect(() => {
    async function Track() {
      await Analytics.track(Analytics.events.NAVIGATE_TO_PROFILE)
    }
    Track()
  }, [])
  useEffect(() => {
    props.navigation.setOptions({ headerShown: false })
  }, [props.navigation])

  useEffect(() => {
    if (profile) {
      stableProfileRef.current = {
        ...(stableProfileRef.current ?? {}),
        ...profile
      }
    }
  }, [profile])

  useEffect(() => {
    return () => {
      setSpinnerLoading(false)
    }
  }, [])

  const onCompletedDeactivate = () => {
    setDeleteModalVisible(false)
    // The auth-gated navigator remounts to guest Discovery once logout clears
    // the token — no manual navigation.
    logout()
      .then(() => {
        FlashMessage({ message: t('accountDeactivated'), duration: 5000 })
      })
      .catch((error) => {
        logger.error('Account: request failed', error)
      })
  }
  const onErrorDeactivate = (error) => {
    setDeleteError(errorText(error, t))
  }

  const [deactivated, { loading: deactivateLoading }] = useMutation(DEACTIVATE, {
    onCompleted: onCompletedDeactivate,
    onError: onErrorDeactivate
  })

  const handleCancel = () => {
    setModalVisible(false)
  }
  const handleLogout = async() => {
    try {
      setSpinnerLoading(true)
      setModalVisible(false)
      await Analytics.track(Analytics.events.USER_LOGGED_OUT)
      await Analytics.identify(null, null)
      // logout() clears the token; the auth-gated navigator remounts itself to
      // the guest Discovery screen. No manual navigation needed (doing both
      // caused the Login-flash -> Discovery -> refresh jank).
      await logout()
      FlashMessage({ message: t('logoutMessage') })
    } catch (error) {
      setSpinnerLoading(false)
      logger.error('Error during logout', error)
    }
  }
  const logoutClick = () => {
    setModalVisible(true)
  }

  // The sign-out runs in onCompletedDeactivate: a refused deletion must leave the person signed in
  function deactivatewithemail() {
    setDeleteError(null)
    deactivated({ variables: { isActive: false, email: resolvedProfile?.email ?? '' } })
  }

  const openDeleteModal = () => {
    setDeleteError(null)
    setDeleteModalVisible(true)
  }

  if (errorProfile) {
    FlashMessage({
      message: t('errorInProfile')
    })
  }

  // Show the full-screen loader ONLY until the profile has loaded the first
  // time. After that, background refetches (e.g. toggling a notification
  // preference) may briefly flip loadingProfile true or return undefined data
  // from the cache-first refetch — but we must never blank the screen again,
  // or all the content below the toggles disappears and flickers back.
  if (resolvedProfile) hasLoadedProfileRef.current = true
  if ((loadingProfile && !hasLoadedProfileRef.current) || spinnerLoading) return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface }}><Spinner /></View>

  return (
    <View style={{ flex: 1, backgroundColor: c.surface, paddingTop: insets.top }}>
      <AppBar title={t('Account')} onBack={() => navigation.goBack()} backLabel={t('dsBack')} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : null} style={{ flex: 1 }}>
        <ScrollView
          contentContainerStyle={[ds.body, { paddingBottom: Math.max(insets.bottom, space[4]) + space[4] }]}
          showsVerticalScrollIndicator={false}
          alwaysBounceVertical={false}
        >
          <View style={ds.group}>
            <InfoRow
              icon='phone'
              title={t('phone')}
              detail={resolvedProfile?.phone}
              verified={resolvedProfile?.phoneIsVerified}
              onPress={() => navigation.navigate('PhoneNumber', { prevScreen: 'Account' })}
            />
            <InfoRow
              icon='user'
              title={t('name')}
              detail={resolvedProfile?.name}
              onPress={() => navigation.navigate('EditName', { name: resolvedProfile?.name, phone: resolvedProfile?.phone })}
            />
            {resolvedProfile?.email ? <InfoRow icon='chat' title={t('email')} detail={resolvedProfile.email} verified={resolvedProfile.emailIsVerified} /> : null}
          </View>

          <View style={[ds.section, ds.group]}>
            <Button variant='danger' block label={t('Logout')} onPress={logoutClick} />
            <Button variant='quiet' block label={t('DeleteAccount')} onPress={openDeleteModal} />
          </View>
        </ScrollView>

        <Modal transparent animationType='slide' visible={deleteModalVisible} onRequestClose={() => setDeleteModalVisible(false)}>
          <View style={ds.layout}>
            <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(14,22,51,0.45)' }]} onPress={() => setDeleteModalVisible(false)} />
            <View style={[ds.sheet, { backgroundColor: c.surfaceRaised, paddingBottom: Math.max(insets.bottom, space[4]) }, shadow.float]}>
              <View style={ds.sheetHead}>
                <DText variant='h3' style={{ flex: 1 }}>{t('DeleteConfirmation')}</DText>
                <IconButton icon='close' variant='ghost' label={t('noDelete')} onPress={() => setDeleteModalVisible(false)} />
              </View>
              <DText variant='body' color='inkMuted'>{t('permanentDeleteMessage')}</DText>
              {deleteError ? <DText variant='bodyStrong' color='danger' accessibilityRole='alert'>{deleteError}</DText> : null}
              <Button variant='danger' size='lg' block label={t('yesSure')} loading={deactivateLoading} disabled={deactivateLoading} onPress={deactivatewithemail} />
              <Button variant='quiet' size='lg' block label={t('noDelete')} disabled={deactivateLoading} onPress={() => setDeleteModalVisible(false)} />
            </View>
          </View>
        </Modal>

        <LogoutModal visible={modalVisible} onCancel={handleCancel} onLogout={handleLogout} showCrossButton />
      </KeyboardAvoidingView>
    </View>
  )
}

// Profile field with an optional verified badge; tappable when onPress is given.
function InfoRow({ icon, title, detail, verified, onPress }) {
  const { c } = useDastras()
  const { t } = useTranslation()
  return (
    <Card onPress={onPress} style={ds.row}>
      <View style={[ds.tile, { backgroundColor: c.blueSoft }]}>
        <Icon name={icon} size={22} color={c.blue} />
      </View>
      <View style={{ flex: 1 }}>
        <DText variant='caption' color='inkMuted'>{title}</DText>
        <DText variant='bodyStrong' numberOfLines={2}>{detail || '—'}</DText>
      </View>
      {verified !== undefined && detail ? <StatusPill tone={verified ? 'blue' : 'danger'} label={verified ? t('dsVerified') : t('dsUnverified')} /> : null}
      {onPress ? <Icon name='chevron-right' size={20} color={c.inkMuted} /> : null}
    </Card>
  )
}

const ds = StyleSheet.create({
  body: { padding: space[4] },
  group: { gap: space[2] },
  section: { marginTop: space[6] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3], paddingVertical: space[3] },
  tile: { width: 40, height: 40, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  layout: { flex: 1, justifyContent: 'flex-end' },
  sheet: { padding: space[4], gap: space[3], borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg },
  sheetHead: { flexDirection: 'row', alignItems: 'center', gap: space[2] }
})

export default Account
