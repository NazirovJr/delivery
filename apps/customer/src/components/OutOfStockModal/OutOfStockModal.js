import React from 'react'
import { Modal, Pressable, StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { Button, DText, radius, space, useDastras } from '../../ui/dastras'

const OutOfStockModal = ({ visible, onClose }) => {
  const { t } = useTranslation()
  const { c, shadow } = useDastras()

  return (
    <Modal visible={visible} transparent animationType='fade' onRequestClose={onClose}>
      <View style={ds.overlay}>
        <Pressable style={[StyleSheet.absoluteFill, ds.backdrop]} onPress={onClose} />
        <View style={[ds.dialog, { backgroundColor: c.surfaceRaised }, shadow.float]}>
          <DText variant='h3' align='center'>{t('dsOutOfStockTitle')}</DText>
          <DText color='inkMuted' align='center'>{t('dsOutOfStockText')}</DText>
          <Button variant='primary' size='lg' block label={t('dsOk')} onPress={onClose} />
        </View>
      </View>
    </Modal>
  )
}

const ds = StyleSheet.create({
  overlay: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  backdrop: { backgroundColor: 'rgba(12, 26, 79, 0.55)' },
  dialog: { width: '82%', borderRadius: radius.lg, padding: space[6], gap: space[3] }
})

export default OutOfStockModal
