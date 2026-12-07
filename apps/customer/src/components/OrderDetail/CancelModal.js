import React, { useState, useEffect } from 'react'
import { View, Modal, Pressable, StyleSheet } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTranslation } from 'react-i18next'
import { Button, DText, SheetRibbon, radius, space, useDastras } from '../../ui/dastras'
import { ORDER_STATUS_ENUM } from '../../utils/enums'

export const CancelModal = ({ modalVisible, setModalVisible, cancelOrder, orderStatus }) => {
  const { t } = useTranslation()
  const { c, shadow } = useDastras()
  const insets = useSafeAreaInsets()
  const [isCancelling, setIsCancelling] = useState(false)
  const cancelled = orderStatus === ORDER_STATUS_ENUM.CANCELLED

  useEffect(() => {
    if (cancelled) setIsCancelling(false)
  }, [cancelled])

  const handleCancelOrder = async () => {
    setIsCancelling(true)
    await cancelOrder()
    setIsCancelling(false)
  }

  return (
    <Modal animationType='slide' visible={modalVisible} transparent onRequestClose={setModalVisible}>
      <View style={ds.layout}>
        <Pressable style={[StyleSheet.absoluteFill, ds.backdrop]} onPress={setModalVisible} />
        <View style={[ds.sheet, { backgroundColor: c.surfaceRaised, paddingBottom: Math.max(insets.bottom, space[4]) }, shadow.float]}>
          <SheetRibbon />
          <DText variant='h2'>{t(cancelled ? 'yourOrderCancelled' : 'cancelOrder')}</DText>
          <DText color='inkMuted'>{t(cancelled ? 'anyQuestions' : 'cancelAnyway')}</DText>
          {!cancelled && (
            <View style={ds.actions}>
              <Button variant='danger' size='lg' block label={t('cancelOrder')} loading={isCancelling} disabled={isCancelling} onPress={handleCancelOrder} />
              <Button variant='quiet' size='lg' block label={t('waitForOrder')} onPress={setModalVisible} />
            </View>
          )}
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
