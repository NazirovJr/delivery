import React from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { DText, Icon, PhotoSlot, formatPrice, radius, space, useDastras } from '../../ui/dastras'

const ReorderItem = ({ quantity, dealName, optionsTitle, itemImage, dealPrice, checked, onPress, unavailable }) => {
  const { t } = useTranslation()
  const { c, shadow } = useDastras()
  const options = optionsTitle?.join(', ')

  const title = quantity > 1 ? `${quantity} × ${dealName}` : dealName

  if (unavailable) {
    return (
      <View style={[ds.row, { backgroundColor: c.surfaceRaised, borderColor: 'transparent' }]}>
        <View style={ds.info}>
          <DText variant='bodyStrong' color='inkMuted'>{title}</DText>
          <DText variant='caption' color='danger'>{t('dsOutOfStock')}</DText>
        </View>
      </View>
    )
  }

  return (
    <Pressable
      accessibilityRole='checkbox'
      accessibilityState={{ checked: !!checked }}
      onPress={onPress}
      style={[ds.row, { backgroundColor: c.surfaceRaised, borderColor: checked ? c.blue : 'transparent' }, shadow.card]}
    >
      <View style={ds.photo}>
        <PhotoSlot uri={itemImage || null} ratio={1} icon='bowl' />
      </View>
      <View style={ds.info}>
        <DText variant='bodyStrong' numberOfLines={2}>{title}</DText>
        {!!options && <DText variant='caption' color='inkMuted' numberOfLines={2}>{options}</DText>}
        <DText variant='price'>{formatPrice(dealPrice)}</DText>
      </View>
      <View style={[ds.box, { borderColor: checked ? c.blue : c.line, backgroundColor: checked ? c.blue : 'transparent' }]}>
        {checked ? <Icon name='check' size={16} strokeWidth={2.4} color={c.onBlue} /> : null}
      </View>
    </Pressable>
  )
}

const ds = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3], padding: space[3], borderRadius: radius.md, borderWidth: 2 },
  photo: { width: 64 },
  info: { flex: 1, gap: 2 },
  box: { width: 24, height: 24, borderRadius: radius.xs / 2, borderWidth: 2, alignItems: 'center', justifyContent: 'center' }
})

export default ReorderItem
