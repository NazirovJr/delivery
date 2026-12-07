import React from 'react'
import { View } from 'react-native'
import { useNavigation } from '@react-navigation/native'
import { useTranslation } from 'react-i18next'
import { CartBar, space } from '../../../ui/dastras'
import useCartSummary from '../../../ui/hooks/useCartSummary'

// Kit CartBar floating over the bottom of a screen while the cart has items.
function FloatingCartBar({ bottom = space[4] }) {
  const { t } = useTranslation()
  const navigation = useNavigation()
  const { count, total } = useCartSummary()
  if (!(count > 0)) return null
  return (
    <View pointerEvents='box-none' style={{ position: 'absolute', left: space[4], right: space[4], bottom }}>
      <CartBar count={count} total={total} label={t('dsCart')} eta={t('dsCartEta')} onPress={() => navigation.navigate('Cart')} />
    </View>
  )
}

export default React.memo(FloatingCartBar)
