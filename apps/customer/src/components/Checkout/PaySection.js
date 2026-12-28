import React from 'react'
import { StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { changeNotes } from '../../utils/checkoutFlow'
import { Chip, ChipRow, DText, Icon, formatPrice, space, useDastras } from '../../ui/dastras'

// «Оплата»: cash, and optionally the banknote to bring change for
export const PaySection = ({ isPickup, total, change, onChange, transferHint }) => {
  const { t } = useTranslation()
  const { c } = useDastras()
  const notes = changeNotes(total)
  const chip = (value, label) => (
    <Chip key={value} label={label} selected={change === value} onPress={() => onChange(change === value ? null : value)} />
  )

  return (
    <View style={ds.block}>
      <DText variant='h3'>{t('titlePayment')}</DText>
      <View style={ds.row}>
        <Icon name='cash' size={24} color={c.ink} />
        <DText variant='bodyStrong' style={ds.text}>{t(isPickup ? 'dsPayPickup' : 'dsPayCourier')}</DText>
      </View>
      {!!transferHint && <DText variant='caption' color='inkMuted'>{t('dsTransferHint')}</DText>}
      <DText variant='label' color='inkMuted'>{t('dsChangeFrom')}</DText>
      <ChipRow style={ds.chips}>
        {chip(0, t('dsNoChange'))}
        {notes.map((note) => chip(note, formatPrice(note)))}
      </ChipRow>
    </View>
  )
}

const ds = StyleSheet.create({
  block: { gap: space[2] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  text: { flex: 1 },
  chips: { paddingHorizontal: 0 }
})
