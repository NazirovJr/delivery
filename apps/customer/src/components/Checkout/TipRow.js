import React, { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { useQuery } from '@apollo/client'
import gql from 'graphql-tag'
import { useTranslation } from 'react-i18next'
import { getTipping } from '../../apollo/queries'
import { Button, Chip, ChipRow, OptionRow, formatPrice, space } from '../../ui/dastras'
import { FieldError } from './FieldError'
import { CodeInput } from './CodeInput'

const TIPPING = gql`
  ${getTipping}
`

// Collapsed until asked for; nothing is preselected
export const TipRow = ({ tip, onChange }) => {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [other, setOther] = useState(false)
  const [amount, setAmount] = useState('')
  const [error, setError] = useState('')
  const { data } = useQuery(TIPPING, { fetchPolicy: 'cache-and-network', nextFetchPolicy: 'cache-first' })
  const presets = data?.tips?.tipVariations
  if (!presets) return null
  const custom = !!tip && !presets.some((value) => Number(value) === tip)

  function apply() {
    const value = Number(amount.replace(',', '.'))
    if (!Number.isFinite(value)) return setError(t('invalidAmount'))
    if (value <= 0) return setError(t('amountMustBe'))
    onChange(value)
    setOther(false)
    setAmount('')
  }

  return (
    <View style={ds.block}>
      <OptionRow icon='cash' title={t('AddTip')} sub={tip ? formatPrice(tip) : t('optional')} hideControl onPress={() => setOpen((on) => !on)} />
      {open && (
        <>
          <ChipRow style={ds.chips}>
            {presets.map((value) => (
              <Chip key={value} label={formatPrice(Number(value))} selected={tip === Number(value)} onPress={() => { setOther(false); onChange(tip === Number(value) ? 0 : Number(value)) }} />
            ))}
            <Chip label={custom ? formatPrice(tip) : t('Other')} selected={custom} onPress={() => setOther((on) => !on)} />
          </ChipRow>
          {custom && <Button variant='ghost' size='sm' label={t('remove')} onPress={() => onChange(0)} />}
          {other && <CodeInput value={amount} onChangeText={(text) => { setAmount(text); setError('') }} placeholder={t('enterAmount')} keyboardType='decimal-pad' onApply={apply} />}
          <FieldError message={error} />
        </>
      )}
    </View>
  )
}

const ds = StyleSheet.create({
  block: { gap: space[2] },
  chips: { paddingHorizontal: 0 }
})
