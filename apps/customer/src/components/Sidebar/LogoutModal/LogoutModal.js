import React from 'react'
import { View, Modal, Pressable, StyleSheet } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTranslation } from 'react-i18next'
import { Button, DText, IconButton, SheetRibbon, radius, space, useDastras } from '../../../ui/dastras'

const LogoutModal = ({ visible, onCancel, onLogout, showCrossButton }) => {
  const { t } = useTranslation()
  const { c, shadow } = useDastras()
  const insets = useSafeAreaInsets()

  return (
    <Modal visible={visible} animationType='slide' transparent onRequestClose={onCancel}>
      <View style={ds.layout}>
        <Pressable style={[StyleSheet.absoluteFill, ds.backdrop]} onPress={onCancel} />
        <View style={[ds.sheet, { backgroundColor: c.surfaceRaised, paddingBottom: Math.max(insets.bottom, space[4]) }, shadow.float]}>
          <SheetRibbon />
          <View style={ds.head}>
            <DText variant='h2' style={{ flex: 1 }}>{t('LoggingOut')}</DText>
            {showCrossButton && <IconButton icon='close' variant='ghost' label={t('dsBack')} onPress={onCancel} />}
          </View>
          <DText color='inkMuted'>{t('SeeYouAgainSoon')}</DText>
          <Button variant='danger' size='lg' block label={t('Logout')} onPress={onLogout} />
          <Button variant='quiet' size='lg' block label={t('Cancel')} onPress={onCancel} />
        </View>
      </View>
    </Modal>
  )
}

const ds = StyleSheet.create({
  layout: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { backgroundColor: 'rgba(12, 26, 79, 0.55)' },
  sheet: { padding: space[4], paddingTop: space[6], gap: space[3], borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl },
  head: { flexDirection: 'row', alignItems: 'center', gap: space[2] }
})

export default LogoutModal
