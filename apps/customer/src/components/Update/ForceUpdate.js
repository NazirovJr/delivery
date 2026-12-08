import React, { useEffect, useState } from 'react'
import { View, Modal, Linking, Platform, StyleSheet } from 'react-native'
import * as Application from 'expo-application'
import { gql, useQuery } from '@apollo/client'
import { getVersions } from '../../apollo/queries'
import { useTranslation } from 'react-i18next'
import { Button, DText, radius, space, useDastras } from '../../ui/dastras'
import { logger } from '@dastras/core'

const VERSIONS = gql`
  ${getVersions}
`

const compareVersions = (version1, version2) => {
  const v1Parts = version1.split('.').map(Number)
  const v2Parts = version2.split('.').map(Number)

  for (let i = 0; i < Math.max(v1Parts.length, v2Parts.length); i++) {
    const v1 = v1Parts[i] || 0
    const v2 = v2Parts[i] || 0

    if (v1 > v2) return 1
    if (v1 < v2) return -1
  }

  return 0
}

const ForceUpdate = () => {
  const [isUpdateModalVisible, setIsUpdateModalVisible] = useState(false)
  const [currentVersion, setCurrentVersion] = useState(null)
  const { loading, data } = useQuery(VERSIONS)
  const { t } = useTranslation()
  const { c, shadow } = useDastras()

  useEffect(() => {
    const fetchCurrentVersion = async() => {
      const appVersion = await Application.nativeApplicationVersion
      setCurrentVersion(appVersion)
    }

    fetchCurrentVersion()
  }, [])

  useEffect(() => {
    if (data?.getVersions && currentVersion) {
      const { customerAppVersion } = data.getVersions
      const newVersion = Platform.OS === 'ios' ? customerAppVersion.ios : customerAppVersion.android

      if (compareVersions(currentVersion, newVersion) < 0) {
        setIsUpdateModalVisible(true)
      }
    }
  }, [data, currentVersion])

  const handleUpdate = async() => {
    try {
      // The App Store id exists only once the app is published; set it via EAS env.
      const iosId = process.env.EXPO_PUBLIC_IOS_APP_STORE_ID
      const storeUrl =
        Platform.OS === 'ios'
          ? iosId && `https://apps.apple.com/app/id${iosId}`
          : 'https://play.google.com/store/apps/details?id=tj.dastras.customer'
      if (!storeUrl) return

      await Linking.openURL(storeUrl)
    } catch (err) {
      logger.error('Error opening store URL', err)
    }
  }

  if (loading) return null

  return (
    <Modal visible={isUpdateModalVisible} transparent animationType='fade' onRequestClose={() => {}}>
      <View style={ds.overlay}>
        <View style={[ds.dialog, { backgroundColor: c.surfaceRaised }, shadow.float]}>
          <DText variant='h3' align='center'>{t('UpdateAvailable')}</DText>
          <DText color='inkMuted' align='center'>{t('UpdateAvailableText')}</DText>
          <Button variant='primary' size='lg' block label={t('UpdateNow')} onPress={handleUpdate} />
        </View>
      </View>
    </Modal>
  )
}

const ds = StyleSheet.create({
  overlay: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(12, 26, 79, 0.55)' },
  dialog: { width: '82%', borderRadius: radius.lg, padding: space[6], gap: space[3] }
})

export default ForceUpdate
