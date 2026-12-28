import React from 'react'
import { View } from 'react-native'
import useMultivendorTheme from '../../ui/designSystem/useMultivendorTheme'
import ShimmerImage from '../ShimmerImage/ShimmerImage'
import { DText, Press, radius, useDastras } from '../../ui/dastras'

const CollectionCard = ({ onPress, image, name, selected = false, icon = 'bowl' }) => {
  const { c } = useDastras()
  // Tile size stays on the shared token: Menu's getItemLayout is computed from it.
  const { tokens } = useMultivendorTheme()
  const size = tokens?.sizes?.compactTile ?? 80
  const imageUrl = image ? image.split('#')[0] : null

  return (
    <Press accessibilityRole='button' accessibilityState={{ selected }} onPress={onPress} style={{ width: size, alignItems: 'center' }}>
      <View
        style={{
          width: size,
          height: size,
          borderRadius: radius.md,
          overflow: 'hidden',
          borderWidth: 2,
          borderColor: selected ? c.blue : 'transparent'
        }}
      >
        <ShimmerImage imageUrl={imageUrl} style={{ width: '100%', height: '100%' }} resizeMode='cover' fallbackIcon={icon} />
      </View>
      <DText
        variant='label'
        align='center'
        numberOfLines={2}
        style={{ marginTop: 8, color: selected ? c.blue : c.ink, width: '100%' }}
      >
        {name}
      </DText>
    </Press>
  )
}

export default React.memo(CollectionCard)
