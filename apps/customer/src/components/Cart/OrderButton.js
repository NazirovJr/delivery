import React from 'react'
import { useTranslation } from 'react-i18next'
import { Button, DText, formatPrice } from '../../ui/dastras'
import { totalKind } from '../../utils/orderPricing'

// The bottom button of the cart and the checkout: missing amount above, the sum to pay on the button.
function OrderButton({ pricing, label, loading, disabled, onPress }) {
  const { t } = useTranslation()
  const kind = totalKind(pricing)
  const total = formatPrice(pricing.total)
  return (
    <>
      {pricing.missing > 0 && <DText variant='caption' color='danger'>{t('dsMinOrderMissing', { amount: formatPrice(pricing.missing) })}</DText>}
      <Button
        variant='primary'
        size='lg'
        block
        label={label}
        trailing={kind === 'exact' ? total : kind === 'approximate' ? t('dsApprox', { amount: total }) : undefined}
        loading={loading || pricing.deliveryState === 'loading'}
        disabled={disabled || pricing.missing > 0}
        onPress={onPress}
      />
    </>
  )
}

export default OrderButton
