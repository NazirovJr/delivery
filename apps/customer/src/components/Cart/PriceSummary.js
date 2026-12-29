import React from 'react'
import { StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { Card, DText, formatPrice, radius, space, useDastras } from '../../ui/dastras'
import { totalKind } from '../../utils/orderPricing'

// Goods, discount, delivery, tax, tip and total of useCartPricing; never presents an estimate as exact.
function PriceSummary({ pricing, message, title, ownDelivery, showTip }) {
  const { t } = useTranslation()
  const { c } = useDastras()
  const { deliveryState: state, delivery, deliveryBase, freeFrom, freeRemaining } = pricing
  const priced = state === 'exact' || state === 'approximate'
  const free = priced && delivery === 0 && deliveryBase > 0
  const amount = free ? t('dsFree') : formatPrice(delivery)
  const total = formatPrice(pricing.total)
  const kind = totalKind(pricing)

  return (
    <Card style={[styles.totals, { borderColor: c.line }]}>
      {!!title && <DText variant='h3'>{title}</DText>}
      <Row label={t('dsDishes')} value={formatPrice(pricing.goods)} />
      {pricing.discount > 0 && <Row label={t('voucherDiscount')} value={`-${formatPrice(pricing.discount)}`} />}
      {priced && <Row label={t('dsDelivery')} value={state === 'approximate' && !free ? t('dsApprox', { amount }) : amount} was={free ? formatPrice(deliveryBase) : null} />}
      {state === 'loading' && <Row label={t('dsDelivery')} value={t('dsCounting')} />}
      {state === 'unknown' && <DText variant='caption' color='inkMuted'>{t('dsDeliveryLater')}</DText>}
      {state === 'unavailable' && <DText variant='caption' style={{ color: c.danger }}>{message || t('dsNoDelivery')}</DText>}
      {priced && !!ownDelivery && <DText variant='caption' color='inkMuted'>{t('dsOwnDelivery')}</DText>}
      {priced && freeFrom > 0 && (
        <DText variant='caption' color='inkMuted'>
          {freeRemaining > 0 ? t('dsFreeDeliveryAdd', { amount: formatPrice(freeRemaining) }) : t('dsFreeDeliveryFrom', { amount: formatPrice(freeFrom) })}
        </DText>
      )}
      {pricing.tax > 0 && <Row label={t('taxFee')} value={formatPrice(pricing.tax)} />}
      {!!showTip && pricing.tip > 0 && <Row label={t('tip')} value={formatPrice(pricing.tip)} />}
      <View style={[styles.divider, { backgroundColor: c.line }]} />
      <View style={styles.row}>
        <DText variant='h3' style={styles.label}>{t(state === 'unknown' || state === 'unavailable' ? 'dsTotalNoDelivery' : 'dsTotal')}</DText>
        <DText variant='price'>{state === 'loading' ? t('dsCounting') : kind === 'approximate' ? t('dsApprox', { amount: total }) : total}</DText>
      </View>
    </Card>
  )
}

function Row({ label, value, was }) {
  return (
    <View style={styles.row}>
      <DText color='inkMuted' style={styles.label}>{label}</DText>
      <View style={styles.was}>
        {!!was && <DText color='inkMuted' style={{ textDecorationLine: 'line-through' }}>{was}</DText>}
        <DText variant='bodyStrong'>{value}</DText>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  totals: { borderWidth: 1, borderRadius: radius.md, gap: space[2] },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[3] },
  label: { flexShrink: 1 },
  was: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  divider: { height: 1, marginVertical: space[1] }
})

export default PriceSummary
