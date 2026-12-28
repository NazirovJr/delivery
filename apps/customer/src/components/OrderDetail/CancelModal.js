import React from 'react'
import { View, Modal, Pressable, StyleSheet } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTranslation } from 'react-i18next'
import { Button, DText, SheetRibbon, radius, space, useDastras } from '../../ui/dastras'

export const CancelModal = ({ modalVisible, setModalVisible, cancelOrder, loading }) => {
  const { t } = useTranslation()
  const { c, shadow } = useDastras()
  const insets = useSafeAreaInsets()

  return (
    <Modal animationType='slide' visible={modalVisible} transparent onRequestClose={setModalVisible}>
      <View style={ds.layout}>
        <Pressable style={[StyleSheet.absoluteFill, ds.backdrop]} onPress={setModalVisible} />
        <View style={[ds.sheet, { backgroundColor: c.surfaceRaised, paddingBottom: Math.max(insets.bottom, space[4]) }, shadow.float]}>
          <SheetRibbon />
          <DText variant='h2'>{t('dsCancelAsk')}</DText>
          <View style={ds.actions}>
            <Button variant='danger' size='lg' block label={t('dsCancelYes')} loading={loading} disabled={loading} onPress={cancelOrder} />
            <Button variant='quiet' size='lg' block label={t('dsCancelNo')} onPress={setModalVisible} />
          </View>
        </View>
      </View>
    </Modal>
  )
}

const ds = StyleSheet.create({
  layout: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { backgroundColor: 'rgba(12, 26, 79, 0.55)' },
  sheet: { padding: space[4], paddingTop: space[6], gap: space[3], borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl },
  actions: { gap: space[2], marginTop: space[2] }
})
