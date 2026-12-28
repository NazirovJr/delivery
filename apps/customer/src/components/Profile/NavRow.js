import React from 'react'
import { View, StyleSheet } from 'react-native'
import { Card, DText, Icon, radius, space, useDastras } from '../../ui/dastras'

// Settings-style list row: tinted icon tile, title, optional value, chevron.
export default function NavRow({ icon, title, value, onPress, danger }) {
  const { c } = useDastras()
  return (
    <Card onPress={onPress} style={ds.row}>
      <View style={[ds.tile, { backgroundColor: danger ? c.dangerSoft : c.blueSoft }]}>
        <Icon name={icon} size={22} color={danger ? c.danger : c.blue} />
      </View>
      <DText variant='bodyStrong' style={{ flex: 1, color: danger ? c.danger : c.ink }} numberOfLines={2}>{title}</DText>
      {value ? <DText variant='caption' color='inkMuted' numberOfLines={2} style={{ flexShrink: 1 }}>{value}</DText> : null}
      <Icon name='chevron-right' size={20} color={c.inkMuted} />
    </Card>
  )
}

const ds = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3], paddingVertical: space[3] },
  tile: { width: 40, height: 40, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' }
})
