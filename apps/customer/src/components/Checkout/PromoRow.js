import React, { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { useMutation } from '@apollo/client'
import gql from 'graphql-tag'
import { useTranslation } from 'react-i18next'
import { applyCoupon } from '../../apollo/mutations'
import { FlashMessage } from '../../ui/FlashMessage/FlashMessage'
import { Button, OptionRow, formatPrice, space } from '../../ui/dastras'
import { CodeInput } from './CodeInput'
import { errorText } from '../../utils/errorText'

const APPLY_COUPON = gql`
  ${applyCoupon}
`

export const PromoRow = ({ coupon, setCoupon, discount, restaurantId }) => {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [code, setCode] = useState('')
  const [error, setError] = useState('')

  const [mutate, { loading }] = useMutation(APPLY_COUPON, {
    onCompleted: (data) => {
      const found = data?.coupon?.coupon
      if (!found?.enabled) return setError((!found && data?.coupon?.message) || t(found ? 'coupanFailed' : 'invalidCoupan'))
      setCoupon(found)
      FlashMessage({ message: t('coupanApply') })
      setCode('')
      setOpen(false)
    },
    onError: (e) => (e.networkError ? FlashMessage({ message: errorText(e, t) }) : setError(t('invalidCoupan')))
  })
  const apply = () => (code.trim() ? mutate({ variables: { coupon: code, restaurantId } }) : setError(t('dsPromoEmpty')))

  if (coupon) {
    return (
      <View style={ds.block}>
        <OptionRow icon='tag' title={`${coupon.title} · ${t('dsApplied')}`} sub={`-${formatPrice(discount)}`} checked hideControl />
        <Button variant='ghost' size='sm' label={t('remove')} onPress={() => setCoupon(null)} />
      </View>
    )
  }
  return (
    <View style={ds.block}>
      <OptionRow icon='tag' title={t('applyVoucher')} hideControl onPress={() => setOpen((on) => !on)} />
      {open && <CodeInput value={code} onChangeText={(text) => { setCode(text); setError('') }} placeholder={t('inputCode')} autoCapitalize='characters' autoCorrect={false} loading={loading} onApply={apply} error={error} />}
    </View>
  )
}

const ds = StyleSheet.create({
  block: { gap: space[2] }
})
