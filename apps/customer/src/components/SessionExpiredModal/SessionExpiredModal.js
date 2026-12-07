import React from 'react'
import { Modal, StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { Button, DText, Icon, radius, space, useDastras } from '../../ui/dastras'

const SessionExpiredModal = ({ visible, onLogin }) => {
  const { t } = useTranslation()
  const { c, shadow } = useDastras()

  return (
    <Modal visible={visible} animationType='fade' transparent>
      <View style={ds.overlay}>
        <View style={[ds.card, { backgroundColor: c.surfaceRaised }, shadow.float]}>
          <View style={[ds.tile, { backgroundColor: c.blueSoft }]}>
            <Icon name='user' size={28} color={c.blue} />
          </View>
          <DText variant='h2' style={ds.center}>{t('dsSessionTitle')}</DText>
          <DText color='inkMuted' style={ds.center}>{t('dsSessionText')}</DText>
          <Button variant='primary' size='lg' block label={t('loginBtn')} onPress={onLogin} />
        </View>
      </View>
    </Modal>
  )
}

const ds = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: space[5], backgroundColor: 'rgba(12, 26, 79, 0.55)' },
  card: { width: '100%', maxWidth: 420, padding: space[5], gap: space[3], borderRadius: radius.xl, alignItems: 'center' },
  tile: { width: 64, height: 64, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  center: { textAlign: 'center' }
})

export default SessionExpiredModal
