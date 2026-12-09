import React from 'react'
import { View, Modal, Pressable, StyleSheet } from 'react-native'
import { useTranslation } from 'react-i18next'
import { Button, DText, radius, space, useDastras } from '../../ui/dastras'

export const WrongAddressModal = ({
  modalVisible,
  setModalVisible,
  handleNavigation
}) => {
  const { t } = useTranslation()
  const { c, shadow } = useDastras()

  return (
    <Modal animationType="slide" visible={modalVisible} transparent={true} onRequestClose={setModalVisible}>
      <Pressable style={ds.backdrop} onPress={setModalVisible}>
        <Pressable style={[ds.card, { backgroundColor: c.surfaceRaised }, shadow.float]}>
          <DText variant='h3' align='center'>{t("Can't deliver to this address")}</DText>
          <DText color='inkMuted' align='center'>
            {t('This restaurant doesn’t deliver to your location. Please explore restaurants available in your delivery area')}{'.'}
          </DText>
          <View style={ds.actions}>
            <Button variant='primary' size='lg' block label={t('Select another one')} onPress={handleNavigation} />
            <Button variant='quiet' size='lg' block label={t('close')} onPress={setModalVisible} />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  )
}

const ds = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(14,22,51,0.45)', justifyContent: 'center', alignItems: 'center' },
  card: { width: '90%', padding: space[5], gap: space[3], borderRadius: radius.lg },
  actions: { gap: space[2], marginTop: space[2] }
})
