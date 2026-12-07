import React from 'react'
import { View, StyleSheet } from 'react-native'
import { Icon, Press, DText, radius, space, useDastras } from '../../ui/dastras'

export const FulfillmentMode = ({ isPickup, setIsPickup, t }) => {
  const { c } = useDastras()
  return (
    <View style={[ds.track, { backgroundColor: c.surfaceSunken, borderColor: c.line }]}>
      <Segment selected={!isPickup} icon='scooter' title={t('Delivery')} onSelect={() => setIsPickup(false)} />
      <Segment selected={isPickup} icon='bag' title={t('Pickup')} onSelect={() => setIsPickup(true)} />
    </View>
  )
}

const Segment = ({ selected, icon, title, onSelect }) => {
  const { c } = useDastras()
  const fg = selected ? c.onSaffron : c.ink
  return (
    <Press
      accessibilityRole='button'
      accessibilityState={{ selected }}
      onPress={onSelect}
      style={[ds.segment, selected && { backgroundColor: c.saffron }]}
    >
      <Icon name={icon} size={20} color={fg} />
      <DText variant='bodyStrong' style={{ color: fg }}>{title}</DText>
    </Press>
  )
}

const ds = StyleSheet.create({
  track: { flexDirection: 'row', padding: 3, marginTop: space[2], borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth },
  segment: { flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space[2], borderRadius: radius.sm }
})
