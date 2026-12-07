import React from 'react'
import { View, StyleSheet } from 'react-native'
import Bone from './Bone'
import { radius, space, useDastras } from '../../../ui/dastras'

const TopBrandsLoadingUI = () => {
  const { c } = useDastras()

  return (
    <View style={ds.section}>
      <View style={ds.head}>
        <Bone width={112} height={22} />
        <Bone width={58} height={18} />
      </View>
      <View style={ds.row}>
        {[0, 1, 2].map((item) => (
          <View key={item} style={[ds.item, { backgroundColor: c.surfaceRaised, borderColor: c.line }]}>
            <Bone height={86} borderRadius={0} />
            <View style={[ds.logo, { backgroundColor: c.surfaceRaised }]}>
              <Bone width={50} height={50} borderRadius={radius.pill} />
            </View>
            <View style={ds.text}>
              <Bone width='78%' height={13} />
              <Bone width='52%' height={11} />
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
  item: { width: 148, borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  logo: { position: 'absolute', top: 58, start: 9, padding: 3, borderRadius: radius.pill },
  text: { paddingTop: 33, paddingHorizontal: space[3], paddingBottom: space[3], gap: space[2] }
})

export default TopBrandsLoadingUI
