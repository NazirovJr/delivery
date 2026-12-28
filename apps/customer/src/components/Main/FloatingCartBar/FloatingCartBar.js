import React from 'react'
import { View } from 'react-native'
import { space } from '../../../ui/dastras'
import CartButton from '../../Cart/CartButton'
import useCartSummary from '../../../ui/hooks/useCartSummary'

// Kit CartBar floating over the bottom of a screen while the cart has items.
function FloatingCartBar({ bottom = space[4] }) {
  const { count } = useCartSummary()
  if (!(count > 0)) return null
  return (
    <View pointerEvents='box-none' style={{ position: 'absolute', left: space[4], right: space[4], bottom }}>
      <CartButton />
    </View>
  )
}

export default React.memo(FloatingCartBar)
