import React, { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { DText, Icon, Press, space, useDastras } from '../../ui/dastras'
import { InstructionsModal } from './InstructionsModal'

export const SpecialInstructions = ({ theme, instructions, onSubmitInstructions, t }) => {
  const { c } = useDastras()
  const [value, setValue] = useState(instructions)
  const [isVisible, setIsVisible] = useState(false)
  const isRTL = !!theme?.isRTL
  const align = { textAlign: isRTL ? 'right' : 'left' }
  const hideModal = _ => {
    setIsVisible(false)
  }
  const showModal = _ => {
    setIsVisible(true)
  }

  const onSubmit = _ => {
    onSubmitInstructions(value)
    hideModal()
  }

  return (
      <Press
        accessibilityRole='button'
        style={[ds.row, { flexDirection: isRTL ? 'row-reverse' : 'row', borderBottomColor: c.line }]}
        onPress={showModal}
      >
        <Icon name='chat' size={22} color={c.inkMuted} />
        <View style={ds.copy}>
          <DText variant='bodyStrong' style={align}>{t('AddMessageforRestaurant')}</DText>
          <DText variant='caption' color='inkMuted' numberOfLines={2} style={align}>
            {instructions || t('specialRequest')}
          </DText>
        </View>
        <Icon name={isRTL ? 'chevron-left' : 'chevron-right'} size={20} color={c.inkMuted} />
        <InstructionsModal theme={theme} isVisible={isVisible} hideModal={hideModal} onSubmit={onSubmit} value={value} setValue={setValue} t={t} />
      </Press>
  )
}

const ds = StyleSheet.create({
  row: { minHeight: 64, alignItems: 'center', gap: space[3], paddingVertical: space[3], borderBottomWidth: StyleSheet.hairlineWidth },
  copy: { flex: 1, minWidth: 0, gap: 2 }
})
