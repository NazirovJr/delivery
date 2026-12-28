import React from 'react'
import { View, Modal, Pressable, StyleSheet } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTranslation } from 'react-i18next'
import { Button, DText, IconButton, radius, space, useDastras } from '../../ui/dastras'

// Bottom sheet that confirms deleting an address.
const DeleteEditModal = ({ address, loading, onDelete, onClose: close }) => {
  const { t } = useTranslation()
  const { c, shadow } = useDastras()
  const insets = useSafeAreaInsets()

  return (
    <Modal animationType='slide' transparent visible={!!address} onRequestClose={close}>
      <View style={ds.layout}>
        <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(14,22,51,0.45)' }]} onPress={close} />
        <View style={[ds.sheet, { backgroundColor: c.surfaceRaised, paddingBottom: Math.max(insets.bottom, space[4]) }, shadow.float]}>
          <View style={ds.head}>
            <DText variant='h3' numberOfLines={2} style={{ flex: 1 }}>
              {address?.deliveryAddress}
            </DText>
            <IconButton icon='close' variant='ghost' label={t('cancel')} onPress={close} />
          </View>
          <Button
            variant='danger'
            size='lg'
            block
            label={t('delete')}
            loading={loading}
            disabled={loading}
            onPress={onDelete}
          />
          <Button variant='quiet' size='lg' block label={t('cancel')} disabled={loading} onPress={close} />
        </View>
      </View>
    </Modal>
  )
}

const ds = StyleSheet.create({
  layout: { flex: 1, justifyContent: 'flex-end' },
  sheet: { padding: space[4], gap: space[3], borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg },
  head: { flexDirection: 'row', alignItems: 'center', gap: space[2] }
})

export default DeleteEditModal
