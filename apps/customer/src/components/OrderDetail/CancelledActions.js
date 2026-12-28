import React from 'react'
import { StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { elsewhereParams, isCancelledOrder, nothingToPay } from '../../utils/orderCancel'
import { isErrand } from '../../utils/errand'
import { Button, DText, space } from '../../ui/dastras'

// What a refused or cancelled order leaves to do.
const CancelledActions = ({ order, navigation, style }) => {
  const { t } = useTranslation()
  if (!isCancelledOrder(order)) return null
  const elsewhere = elsewhereParams(order)
  const canRepeat = !isErrand(order) && !!order.restaurant?._id && !!order.items?.length

  return (
    <View style={[styles.box, style]}>
      {nothingToPay(order) && <DText variant='bodyStrong' align='center'>{t('dsNothingToPay')}</DText>}
      {!!elsewhere && <Button size='lg' block label={t('dsOrderElsewhere')} onPress={() => navigation.navigate('Menu', elsewhere)} />}
      {canRepeat && <Button variant='secondary' size='lg' block label={t('dsRRepeat')} onPress={() => navigation.navigate('Reorder', { item: order })} />}
    </View>
  )
}

const styles = StyleSheet.create({
  box: { gap: space[2] }
})

export default CancelledActions
