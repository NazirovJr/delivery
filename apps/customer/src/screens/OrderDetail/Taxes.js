import React from 'react'
import { View, StyleSheet } from 'react-native'
import { useTranslation } from 'react-i18next'
import { DText, formatPrice, space } from '../../ui/dastras'

const Taxes = ({ tax, deliveryCharges, currency, tip, discountAmount }) => {
  const { t, i18n } = useTranslation()
  const rows = [
    { amount: tax, title: 'taxFee' },
    { amount: deliveryCharges, title: 'delvieryCharges' },
    { amount: tip, title: 'tip' },
    { amount: discountAmount, title: 'voucherDiscount', negative: true }
  ]

  return rows.map((row) => (
    <View key={row.title} style={[ds.row, i18n.dir() === 'rtl' && ds.rtl]}>
      <DText color='inkMuted'>{t(row.title)}</DText>
      <DText variant='bodyStrong'>
        {row.negative && Number(row.amount) > 0 ? '-' : ''}
        {formatPrice(Number(row.amount) || 0, currency)}
      </DText>
    </View>
  ))
}

const ds = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: space[8] },
  rtl: { flexDirection: 'row-reverse' }
})

export default Taxes
