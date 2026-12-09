import React, { useContext } from 'react'
import { StyleSheet, View } from 'react-native'
import { useNavigation } from '@react-navigation/native'
import { useTranslation } from 'react-i18next'
import ConfigurationContext from '../../../context/Configuration'
import { Card, DText, Icon, radius, space, useDastras } from '../../../ui/dastras'

// Two entry tiles of the errand service; hidden while the service is off.
const ErrandTiles = () => {
  const { t } = useTranslation()
  const { c } = useDastras()
  const navigation = useNavigation()
  const configuration = useContext(ConfigurationContext)
  if (!configuration?.errandEnabled) return null

  const tiles = [
    { route: 'ErrandShopping', icon: 'basket', title: 'errandShopping', sub: 'errandShoppingSub' },
    { route: 'ErrandParcel', icon: 'parcel', title: 'errandParcel', sub: 'errandParcelSub' }
  ]
  return (
    <View style={ds.row}>
      {tiles.map((tile) => (
        <Card key={tile.route} onPress={() => navigation.navigate(tile.route)} style={ds.tile}>
          <View style={[ds.icon, { backgroundColor: c.saffronSoft }]}>
            <Icon name={tile.icon} size={24} color={c.ink} />
          </View>
          <DText variant='h3' numberOfLines={2}>{t(tile.title)}</DText>
          <DText variant='caption' color='inkMuted' numberOfLines={2}>{t(tile.sub)}</DText>
        </Card>
      ))}
    </View>
  )
}

const ds = StyleSheet.create({
  row: { flexDirection: 'row', gap: space[3], paddingHorizontal: space[4], marginTop: space[4] },
  tile: { flex: 1, gap: space[2] },
  icon: { width: 44, height: 44, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' }
})

export default React.memo(ErrandTiles)
