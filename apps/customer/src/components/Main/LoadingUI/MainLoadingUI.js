import React from 'react'
import { View, StyleSheet } from 'react-native'
import Bone from './Bone'
import { radius, space, useDastras } from '../../../ui/dastras'

const MainLoadingUI = () => {
  const { c } = useDastras()

  return (
    <View style={ds.section}>
      <View style={ds.head}>
        <Bone width={152} height={22} />
        <Bone width={58} height={18} />
      </View>
      <View style={ds.row}>
        {[0, 1].map((item) => (
          <View key={item} style={[ds.card, { backgroundColor: c.surfaceRaised, borderColor: c.line }]}>
            <Bone height={168} borderRadius={0} />
            <View style={ds.copy}>
              <View style={ds.title}>
                <Bone width='56%' height={18} />
                <Bone width={48} height={22} borderRadius={radius.pill} />
              </View>
              <Bone width='80%' height={12} />
              <View style={ds.meta}>
                <Bone width='25%' height={12} />
                <Bone width='25%' height={12} />
                <Bone width='18%' height={12} />
              </View>
            </View>
          </View>
        ))}
      </View>
    </View>
  )
}

const ds = StyleSheet.create({
  section: { paddingVertical: space[3] },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space[4], marginBottom: space[3] },
  row: { flexDirection: 'row', gap: space[3], paddingLeft: space[4], overflow: 'hidden' },
  card: { width: 276, borderRadius: radius.md, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth },
  copy: { padding: space[3], gap: space[3] },
  title: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  meta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: space[1] }
})

export default MainLoadingUI
