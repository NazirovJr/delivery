import React from 'react'
import { StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { Button, DText, radius, space, useDastras } from '../../ui/dastras'

// Names what cannot be ordered any more and takes it out in one tap.
function CartProblems({ soldOut, gone, onRemove }) {
  const { t } = useTranslation()
  const { c } = useDastras()
  if (!soldOut.length && !gone) return null
  return (
    <View style={[ds.box, { backgroundColor: c.surfaceRaised, borderColor: c.danger }]}>
      {soldOut.length > 0 && <DText variant='bodyStrong'>{t('cartSoldOut', { items: soldOut.join(', ') })}</DText>}
      {gone > 0 && <DText variant='bodyStrong'>{t('cartGone')}</DText>}
      <Button variant='secondary' label={t('cartRemoveSoldOut')} onPress={onRemove} />
    </View>
  )
}

const ds = StyleSheet.create({
  box: { borderWidth: 1, borderRadius: radius.md, padding: space[4], gap: space[3] }
})

export default CartProblems
